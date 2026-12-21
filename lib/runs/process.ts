import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { openSecret, sealSecret, toRunAuth, withTokens, type AuthConfig } from "../credentials/store";
import { getDb, getSql } from "../db/client";
import { approvals, credentials, integrations, operations, runSteps, runs, workflowEdges, workflowSteps, workflows } from "../db/schema";
import { completeAi, DEFAULT_AI_MODEL } from "../runner/ai";
import { runAgent, toolName, type AgentTool, type ProposedCall } from "../runner/agent";
import { executeRun, type RunEdge, type RunResult } from "../runner/execute";
import { fetchUnseenMail } from "../runner/imap";
import { isCronDue } from "../runner/schedule";
import { sendSmtp } from "../runner/smtp";
import { postWebhook } from "../runner/webhook";
import { assertRequestAllowed } from "../runner/ssrf";
import { runSql } from "../runner/sql";
import { runSsh } from "../runner/ssh";
import { getSettings } from "../settings/store";
import { resolvePublicUrl } from "../settings/public-url";
import { deleteRecord, readRecord, writeRecord } from "../data/records";
import { parseWorkerLabels } from "./pools";
import { loadRunVariables } from "../variables/store";
import { recordAudit } from "../audit";
import { resolveRefs } from "../secrets/refs";
import { credentialUses } from "./credential-uses";
import { overlayTenantVariables } from "../variables/tenant";
import { sendGelf } from "./gelf";
import { retryPlan } from "./retry";
import { renderTemplate } from "../runner/template";
import { applyInputs, parseInputs, parseOutputs } from "../workflows/io";
import { insertRunsForWorkflow } from "./queue";
import { errorTargets } from "./error-targets";

export async function claimNextRunId(labels = parseWorkerLabels(process.env.WORKER_LABELS)): Promise<string | null> {
  const sql = getSql();
  const pool = labels.labels;
  return sql.begin(async (tx) => {
    const rows = await tx<{ id: string }[]>`
      SELECT r.id FROM runs r
      JOIN workflows w ON w.id = r.workflow_id
      WHERE r.status = 'queued'
        AND (r.run_after IS NULL OR r.run_after <= now())
        AND (
          w.max_concurrent = 0
          OR (
            SELECT count(*) FROM runs active
            WHERE active.workflow_id = r.workflow_id AND active.status = 'running'
          ) < w.max_concurrent
        )
        AND (
          ${labels.any}::boolean
          OR (
            ${labels.central}::boolean
            AND coalesce(w.worker_label, '') = ''
            AND NOT EXISTS (
              SELECT 1 FROM workflow_steps s
              WHERE s.workflow_id = w.id AND coalesce(s.worker_label, '') <> ''
            )
          )
          OR (
            NOT ${labels.central}::boolean
            AND (coalesce(w.worker_label, '') = '' OR coalesce(w.worker_label, '') = ANY(${pool}))
            AND NOT EXISTS (
              SELECT 1 FROM workflow_steps s
              WHERE s.workflow_id = w.id
                AND coalesce(s.worker_label, '') <> ''
                AND NOT (coalesce(s.worker_label, '') = ANY(${pool}))
            )
            AND (
              coalesce(w.worker_label, '') <> ''
              OR EXISTS (
                SELECT 1 FROM workflow_steps s
                WHERE s.workflow_id = w.id AND coalesce(s.worker_label, '') <> ''
              )
            )
          )
        )
      ORDER BY r.created_at
      FOR UPDATE OF r SKIP LOCKED
      LIMIT 1
    `;
    const id = rows[0]?.id;
    if (!id) return null;
    await tx`UPDATE runs SET status = 'running', started_at = now() WHERE id = ${id}`;
    return id;
  });
}

// Runs a workflow straight away and returns what a caller would get, for filling a form's choices.
export function runWorkflowInline(workflowId: string, input: unknown): Promise<unknown> {
  return callWorkflow(workflowId, input, 0);
}

// Runs another workflow inline. Declared inputs are checked first; declared outputs are what the
// caller gets back, otherwise every step's output keyed by step.
async function callWorkflow(workflowId: string, input: unknown, depth: number): Promise<unknown> {
  const [child] = await getDb().select({ name: workflows.name, inputs: workflows.inputs, outputs: workflows.outputs }).from(workflows).where(eq(workflows.id, workflowId));
  if (!child) throw new Error("The sub-workflow no longer exists.");
  const applied = applyInputs(parseInputs(child.inputs), input);
  if (!applied.ok) throw new Error(`${child.name}: ${applied.error}`);
  const result = await executeWorkflow(workflowId, { body: applied.value }, depth);
  if (result.status === "failed") throw new Error(result.error ?? "The workflow failed.");
  const byStep = Object.fromEntries(result.steps.map((step) => [step.key, step.json]));
  const outputs = parseOutputs(child.outputs);
  if (outputs.length === 0) return byStep;
  const context = { trigger: { body: applied.value }, steps: Object.fromEntries(Object.entries(byStep).map(([key, json]) => [key, { json }])), vars: {} };
  return Object.fromEntries(outputs.map((output) => [output.name, renderTemplate(output.value, context)]));
}

// The actions an agent step may use: listed ones ("App name/operationId"), plus the curated
// (labelled) actions of whole apps it names. Capped so the tool list stays readable.
async function agentTools(config: Record<string, unknown>): Promise<AgentTool[]> {
  const listed = Array.isArray(config.tools) ? config.tools.map(String) : [];
  const apps = Array.isArray(config.apps) ? config.apps.map((app) => String(app).toLowerCase()) : [];
  const rows = await getDb()
    .select({ id: operations.id, operationId: operations.operationId, method: operations.method, path: operations.path, label: operations.label, summary: operations.summary, parameters: operations.parameters, app: integrations.name })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .where(eq(operations.hidden, false));
  const chosen = rows.filter((row) => listed.some((item) => item.toLowerCase() === `${row.app}/${row.operationId}`.toLowerCase()) || (apps.includes(row.app.toLowerCase()) && row.label));
  return chosen.slice(0, 40).map((row, index) => ({
    ref: row.id,
    name: toolName(index, row.operationId),
    label: `${row.app}: ${row.label || row.summary || row.operationId}`,
    method: row.method,
    path: row.path,
    parameters: Array.isArray(row.parameters) ? row.parameters.map((parameter) => String((parameter as { name?: unknown }).name ?? "")).filter(Boolean) : [],
  }));
}

// Makes one call to an installed action with the same credentials a workflow step would get,
// including the tenant's own credential when the run is for a tenant.
async function callActionOnce(operationId: string, input: Record<string, unknown>, tenantId: string | null): Promise<{ ok: boolean; result: unknown }> {
  const db = getDb();
  const [row] = await db
    .select({ method: operations.method, path: operations.path, integrationId: integrations.id, baseUrl: integrations.baseUrl, allowPrivateNetwork: integrations.allowPrivateNetwork, ratePerSecond: integrations.ratePerSecond, authType: integrations.authType, authConfig: integrations.authConfig, secretCiphertext: integrations.secretCiphertext })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .where(eq(operations.id, operationId));
  if (!row) return { ok: false, result: "That action is no longer installed." };
  const [tenantCredential] = tenantId ? await db.select().from(credentials).where(and(eq(credentials.tenantId, tenantId), eq(credentials.integrationId, row.integrationId))) : [];
  const secret = await resolveRefs(openSecret(tenantCredential?.secretCiphertext ?? row.secretCiphertext));
  const result = await executeRun({
    trigger: { body: {} },
    fetch,
    secretValues: Object.values(secret).filter((value) => typeof value === "string" && value.length >= 3),
    steps: [
      {
        key: "call",
        kind: "action",
        method: row.method,
        path: row.path,
        inputTemplate: input,
        retries: 0,
        timeoutMs: 30_000,
        integration: {
          id: row.integrationId,
          baseUrl: row.baseUrl,
          allowPrivateNetwork: row.allowPrivateNetwork,
          ratePerSecond: row.ratePerSecond,
          auth: toRunAuth(tenantCredential?.authType ?? row.authType, (tenantCredential?.authConfig ?? row.authConfig ?? {}) as AuthConfig, secret),
        },
      },
    ],
  });
  const step = result.steps[0];
  return step?.status === "succeeded" ? { ok: true, result: step.json } : { ok: false, result: step?.error ?? result.error ?? "The call failed." };
}

type StepRow = typeof workflowSteps.$inferSelect;
type EdgeRow = typeof workflowEdges.$inferSelect;

// The steps and links a run uses: the published copy, or the saved draft for test runs from the
// editor and for workflows that were never published.
async function loadWorkflowGraph(workflowId: string, useDraft: boolean) {
  const db = getDb();
  const [workflow] = await db
    .select({ publishedVersion: workflows.publishedVersion, publishedSteps: workflows.publishedSteps, publishedEdges: workflows.publishedEdges })
    .from(workflows)
    .where(eq(workflows.id, workflowId));
  const published = !useDraft && (workflow?.publishedVersion ?? 0) > 0;
  const stepRows = published
    ? ((workflow?.publishedSteps ?? []) as StepRow[])
    : await db.select().from(workflowSteps).where(eq(workflowSteps.workflowId, workflowId)).orderBy(asc(workflowSteps.position));
  const edgeRows = published ? ((workflow?.publishedEdges ?? []) as EdgeRow[]) : await db.select().from(workflowEdges).where(eq(workflowEdges.workflowId, workflowId));
  const operationIds = [...new Set(stepRows.map((row) => row.operationId).filter((id): id is string => Boolean(id)))];
  const operationRows =
    operationIds.length > 0
      ? await db
          .select({
            id: operations.id,
            method: operations.method,
            path: operations.path,
            integrationId: integrations.id,
            baseUrl: integrations.baseUrl,
            allowPrivateNetwork: integrations.allowPrivateNetwork,
            ratePerSecond: integrations.ratePerSecond,
            authType: integrations.authType,
            authConfig: integrations.authConfig,
            secretCiphertext: integrations.secretCiphertext,
          })
          .from(operations)
          .leftJoin(integrations, eq(operations.integrationId, integrations.id))
          .where(inArray(operations.id, operationIds))
      : [];
  const operationById = new Map(operationRows.map((row) => [row.id, row]));
  const rows = stepRows.map((step) => {
    const operation = step.operationId ? operationById.get(step.operationId) : undefined;
    return {
      stepKey: step.stepKey,
      kind: step.kind,
      config: step.config,
      credentialId: step.credentialId,
      retries: step.retries,
      timeoutMs: step.timeoutMs,
      continueOnError: step.continueOnError,
      paginate: step.paginate,
      pageStyle: step.pageStyle,
      pageLimit: step.pageLimit,
      pageSize: step.pageSize,
      pageParam: step.pageParam,
      pinned: step.pinned,
      inputTemplate: step.inputTemplate,
      method: operation?.method ?? null,
      path: operation?.path ?? null,
      integrationId: operation?.integrationId ?? null,
      baseUrl: operation?.baseUrl ?? null,
      allowPrivateNetwork: operation?.allowPrivateNetwork ?? null,
      ratePerSecond: operation?.ratePerSecond ?? null,
      authType: operation?.authType ?? null,
      authConfig: operation?.authConfig ?? null,
      secretCiphertext: operation?.secretCiphertext ?? null,
    };
  });
  return { rows, edges: edgeRows };
}

export async function processClaimedRun(runId: string): Promise<void> {
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) return;
  let result: RunResult;
  try {
    result = await executeWorkflow(run.workflowId, (run.triggerPayload ?? {}) as { body?: unknown }, 0, runId);
  } catch (error) {
    await finish(runId, "failed", error instanceof Error ? error.message : "Run failed", []);
    return;
  }
  await finish(runId, result.status, result.error, result.steps, result.waitKey);
}

async function executeWorkflow(workflowId: string, trigger: { body?: unknown }, depth: number, runId?: string): Promise<RunResult> {
  const db = getDb();
  const [runRow] = runId ? await db.select().from(runs).where(eq(runs.id, runId)) : [];
  const { rows, edges } = await loadWorkflowGraph(workflowId, runRow?.useDraft === true);
  const credentialIds = rows
    .flatMap((row) => [row.credentialId, (row.config as { credentialId?: string } | null)?.credentialId])
    .filter((id): id is string => Boolean(id));
  const credentialRows = credentialIds.length > 0 ? await db.select().from(credentials).where(inArray(credentials.id, credentialIds)) : [];
  const credentialById = new Map(credentialRows.map((row) => [row.id, row]));
  const integrationIds = rows.map((row) => row.integrationId).filter((id): id is string => Boolean(id));
  const tenantCredentialRows =
    runRow?.tenantId && integrationIds.length > 0
      ? await db.select().from(credentials).where(and(eq(credentials.tenantId, runRow.tenantId), inArray(credentials.integrationId, integrationIds)))
      : [];
  const decisions: Record<string, "approved" | "rejected"> = {};
  const proposals: Record<string, ProposedCall[]> = {};
  if (runId) {
    const decided = await db.select().from(approvals).where(eq(approvals.runId, runId));
    for (const row of decided) {
      if (row.status === "approved" || row.status === "rejected") decisions[row.stepKey] = row.status;
      if (Array.isArray(row.payload)) proposals[row.stepKey] = row.payload as ProposedCall[];
    }
  }
  const loaded = await loadRunVariables();
  const vars = loaded.vars;
  const secretValues = loaded.secretValues;
  if (runRow?.tenantId) await overlayTenantVariables(runRow.tenantId, vars, secretValues);
  const resolvedVars = await resolveRefs(vars);
  for (const [name, value] of Object.entries(resolvedVars)) {
    if (value !== vars[name]) secretValues.push(value);
    vars[name] = value;
  }
  const openedSecrets = new Map<string, Record<string, string>>();
  for (const ciphertext of [...credentialRows, ...tenantCredentialRows].map((row) => row.secretCiphertext).concat(rows.map((row) => row.secretCiphertext))) {
    if (!ciphertext || openedSecrets.has(ciphertext)) continue;
    const opened = openSecret(ciphertext);
    const resolved = await resolveRefs(opened);
    for (const [field, value] of Object.entries(resolved)) if (value !== opened[field]) secretValues.push(value);
    openedSecrets.set(ciphertext, resolved);
  }
  const open = (ciphertext: string | null) => (ciphertext ? (openedSecrets.get(ciphertext) ?? openSecret(ciphertext)) : openSecret(null));
  const seed = (runRow?.seed ?? undefined) as Record<string, { json: unknown }> | undefined;
  if (rows.some((row) => (row.kind ?? "action") === "action" && !row.baseUrl)) {
    return { status: "failed", error: "An integration is missing its base URL", steps: [] };
  }
  if (runId) {
    const uses = credentialUses(
      rows.map((row) => {
        const credential = row.credentialId ? credentialById.get(row.credentialId) : tenantCredentialRows.find((item) => item.integrationId === row.integrationId);
        const fallback = !credential && row.secretCiphertext && row.integrationId ? `integration:${row.integrationId}` : null;
        return { key: row.stepKey, credentialId: credential?.id ?? fallback };
      }),
    );
    for (const use of uses) await recordAudit("worker", "credential.used", use.credentialId, { runId, stepKey: use.stepKey });
  }
  return executeRun({
    cancelled: runId ? () => cancelRequested(runId) : undefined,
    trigger,
    vars,
    secretValues,
    fetch,
    depth,
    seed,
    startAt: runRow?.startStep || undefined,
    done: seed ? Object.keys(seed) : undefined,
    decisions,
    proposals,
    runAgent: async ({ config, goal, system }) => {
      const settings = await getSettings();
      const credential = credentialById.get(String(config.credentialId ?? ""));
      const apiKey = (credential ? open(credential.secretCiphertext).apiKey : "") || process.env.ANTHROPIC_API_KEY || "";
      const tools = await agentTools(config);
      return runAgent({
        goal,
        system,
        apiKey,
        model: String(config.model ?? "") || settings.aiModel || process.env.AI_MODEL || DEFAULT_AI_MODEL,
        tools,
        maxTurns: Number(config.maxTurns) || 8,
        callAction: (ref, callInput) => callActionOnce(ref, callInput, runRow?.tenantId ?? null),
      });
    },
    runProposals: async (calls) => {
      const results = [];
      for (const call of calls) {
        const outcome = await callActionOnce(call.ref, call.input, runRow?.tenantId ?? null);
        results.push({ label: call.label, ok: outcome.ok, result: outcome.result });
      }
      return results;
    },
    onTokens: async (integrationId, tokens) => {
      const [row] = await db.select({ secretCiphertext: integrations.secretCiphertext }).from(integrations).where(eq(integrations.id, integrationId));
      await db
        .update(integrations)
        .set({ secretCiphertext: sealSecret(withTokens(openSecret(row?.secretCiphertext ?? null), tokens)), updatedAt: new Date() })
        .where(eq(integrations.id, integrationId));
    },
    runWorkflow: (id, input, nextDepth) => callWorkflow(id, input, nextDepth),
    store: async ({ op, key, value }) => {
      const tenantId = runRow?.tenantId ?? null;
      if (op === "delete") {
        await deleteRecord(tenantId, key);
        return { key, deleted: true };
      }
      if (op === "set") {
        await writeRecord(tenantId, key, value);
        return { key, value };
      }
      return { key, value: await readRecord(tenantId, key) };
    },
    sendEmail: async ({ to, subject, text, credentialId }) => {
      const credential = credentialById.get(credentialId ?? "");
      if (!credential) throw new Error("Choose an email credential.");
      const config = (credential.authConfig ?? {}) as { host?: string; port?: number; secure?: boolean; username?: string; from?: string; allowPrivateNetwork?: boolean };
      const secret = openSecret(credential.secretCiphertext);
      await sendSmtp({
        host: config.host ?? "",
        port: Number(config.port) || 587,
        secure: Boolean(config.secure),
        username: config.username ?? "",
        password: secret.password ?? "",
        from: config.from ?? config.username ?? "",
        to,
        subject,
        text,
        allowPrivateNetwork: config.allowPrivateNetwork === true,
      });
    },
    sendWebhook: async ({ credentialId, title, text }) => {
      const credential = credentialById.get(credentialId);
      if (!credential || credential.authType !== "webhook") throw new Error("Choose a webhook.");
      const provider = String((credential.authConfig as { provider?: string } | null)?.provider ?? "generic");
      const url = openSecret(credential.secretCiphertext).url ?? "";
      if (!url) throw new Error("That webhook has no URL.");
      await assertRequestAllowed({ requestUrl: url, baseUrl: new URL(url).origin, allowPrivateNetwork: false });
      await postWebhook(provider, url, { title, text });
    },
    runSsh,
    querySql: (query) => runSql(query),
    completeAi: async ({ allowPrivateNetwork, ...prompt }) => {
      const settings = await getSettings();
      if (prompt.provider === "openai") {
        const base = prompt.baseUrl || "https://api.openai.com/v1";
        await assertRequestAllowed({ requestUrl: base, baseUrl: new URL(base).origin, allowPrivateNetwork: allowPrivateNetwork === true });
        // The worker's own key only ever goes to OpenAI; any other endpoint needs the step's credential.
        const openAiItself = new URL(base).origin === "https://api.openai.com";
        return completeAi({ ...prompt, apiKey: prompt.apiKey || (openAiItself ? process.env.OPENAI_API_KEY || "" : "") });
      }
      return completeAi({ ...prompt, apiKey: prompt.apiKey || process.env.ANTHROPIC_API_KEY || "", model: prompt.model || settings.aiModel || process.env.AI_MODEL || DEFAULT_AI_MODEL });
    },
    onResponse: runId
      ? async ({ status, body }) => {
          const text = typeof body === "string" ? body : JSON.stringify(body);
          await getDb().update(runs).set({ responseStatus: status, responseBody: text.slice(0, 256_000) }).where(eq(runs.id, runId));
        }
      : undefined,
    edges: edges.map((edge) => ({
      from: edge.fromKey,
      to: edge.toKey,
      on: edge.onStatus as RunEdge["on"],
      port: edge.port,
      condition: (edge.condition ?? null) as RunEdge["condition"],
    })),
    steps: rows.map((row) => {
      const credential = row.credentialId ? credentialById.get(row.credentialId) : tenantCredentialRows.find((item) => item.integrationId === row.integrationId);
      const secret = open(credential?.secretCiphertext ?? null);
      const authType = credential?.authType ?? row.authType ?? "none";
      const authConfig = (credential?.authConfig ?? row.authConfig ?? {}) as AuthConfig;
      const authSecret = credential ? secret : open(row.secretCiphertext);
      return {
        key: row.stepKey,
        kind: row.kind,
        method: row.method ?? "",
        path: row.path ?? "",
        inputTemplate: row.inputTemplate,
        config: { ...((credential?.authConfig ?? {}) as Record<string, unknown>), ...((row.config ?? {}) as Record<string, unknown>), credentialId: row.credentialId ?? "" },
        retries: row.retries,
        timeoutMs: row.timeoutMs,
        continueOnError: row.continueOnError,
        paginate: row.paginate,
        pageStyle: (row.pageStyle as "link" | "page" | "offset" | "cursor") || "link",
        pageLimit: row.pageLimit,
        pageSize: row.pageSize,
        pageParam: row.pageParam,
        pinned: row.pinned == null ? undefined : row.pinned,
        secret,
        integration: row.integrationId
          ? {
              id: row.integrationId,
              baseUrl: row.baseUrl ?? "",
              allowPrivateNetwork: row.allowPrivateNetwork ?? false,
              ratePerSecond: row.ratePerSecond ?? 0,
              auth: toRunAuth(authType, authConfig, authSecret),
            }
          : null,
      };
    }),
  });
}

async function cancelRequested(runId: string): Promise<boolean> {
  const [row] = await getDb().select({ at: runs.cancelRequestedAt }).from(runs).where(eq(runs.id, runId));
  return row?.at != null;
}

async function finish(
  runId: string,
  status: RunResult["status"],
  error: string | null,
  steps: {
    key: string;
    status: string;
    request: unknown;
    responseStatus: number | null;
    responseBody: string | null;
    json?: unknown;
    error: string | null;
    durationMs?: number;
  }[],
  waitKey?: string,
) {
  const db = getDb();
  if (steps.length > 0) {
    await db.insert(runSteps).values(
      steps.map((step, position) => ({
        runId,
        position,
        stepKey: step.key,
        status: step.status,
        requestRedacted: step.request,
        responseStatus: step.responseStatus,
        responseBody: step.responseBody,
        error: step.error,
        durationMs: step.durationMs ?? null,
        output: step.json === undefined ? null : step.json,
      })),
    );
  }
  if (status === "waiting" && waitKey) {
    await db.update(runs).set({ status: "waiting", error: null, finishedAt: null }).where(eq(runs.id, runId));
    await ensureApproval(runId, waitKey).catch((failure: unknown) => console.error("approval failed", failure));
    return;
  }
  if (status === "cancelled") {
    const [row] = await db.select({ by: runs.cancelledBy }).from(runs).where(eq(runs.id, runId));
    error = row?.by ? `Cancelled by ${row.by}` : error;
  }
  await db
    .update(runs)
    .set({
      status,
      error,
      finishedAt: new Date(),
      minutesSaved: status === "succeeded" ? sql`(select ${workflows.minutesSaved} from ${workflows} where ${workflows.id} = ${runs.workflowId})` : 0,
    })
    .where(eq(runs.id, runId));
  const settings = await getSettings();
  if (settings.gelfUrl) {
    sendGelf(settings.gelfUrl, { short_message: `run ${status}`, level: status === "failed" ? 3 : 6, run: runId, status }).catch((failure: unknown) => console.error("gelf failed", failure));
  }
  if (status === "failed") await afterFailure(runId, error).catch((failure: unknown) => console.error("failure hook failed", failure));
}

async function ensureApproval(runId: string, stepKey: string) {
  const db = getDb();
  const pending = await db.select().from(approvals).where(and(eq(approvals.runId, runId), eq(approvals.stepKey, stepKey), eq(approvals.status, "pending")));
  if (pending.length > 0) return;
  const token = randomBytes(24).toString("base64url");
  // An agent step's proposed changes ride on its approval, so exactly those run once approved.
  const [waiting] = await db.select({ output: runSteps.output }).from(runSteps).where(and(eq(runSteps.runId, runId), eq(runSteps.stepKey, stepKey)));
  const proposed = (waiting?.output as { proposed?: unknown } | null)?.proposed;
  await db.insert(approvals).values({ runId, stepKey, token, status: "pending", payload: Array.isArray(proposed) ? proposed : null });
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) return;
  const [step] = await db.select().from(workflowSteps).where(and(eq(workflowSteps.workflowId, run.workflowId), eq(workflowSteps.stepKey, stepKey)));
  const config = (step?.config ?? {}) as { to?: string; credentialId?: string };
  if (!config.to) return;
  const settings = await getSettings();
  const link = `${resolvePublicUrl(settings.publicUrl)}/a/${token}`;
  const [credential] = await db.select().from(credentials).where(eq(credentials.id, config.credentialId || settings.failureNotifyCredentialId));
  if (!credential || credential.authType !== "smtp") return;
  const mail = (credential.authConfig ?? {}) as { host?: string; port?: number; secure?: boolean; username?: string; from?: string };
  const secret = openSecret(credential.secretCiphertext);
  await sendSmtp({
    host: mail.host ?? "",
    port: Number(mail.port) || 587,
    secure: Boolean(mail.secure),
    username: mail.username ?? "",
    password: secret.password ?? "",
    from: mail.from ?? mail.username ?? "",
    to: config.to,
    subject: "TinkerFlow approval",
    text: `A workflow is waiting for approval.\n${link}\nOpen the link to approve or reject.`,
  });
}

async function afterFailure(runId: string, error: string | null) {
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run || run.source === "error") return;
  const [workflow] = await db.select().from(workflows).where(eq(workflows.id, run.workflowId));
  const retries = workflow?.retryAttempts ?? 0;
  const plan = retryPlan({ attempt: run.attempt, retries, baseDelaySeconds: workflow?.retryDelaySeconds ?? 60 });
  if (plan.retry) {
    // Another attempt is coming, so error workflows and alerts wait for the last one.
    await db.insert(runs).values({
      workflowId: run.workflowId,
      status: "queued",
      source: "auto-retry",
      startedBy: run.startedBy,
      tenantId: run.tenantId,
      triggerPayload: run.triggerPayload ?? { body: {} },
      attempt: run.attempt + 1,
      runAfter: new Date(Date.now() + plan.delaySeconds * 1000),
    });
    return;
  }
  if (retries > 0) await db.update(runs).set({ deadLetterAt: new Date() }).where(eq(runs.id, runId));
  const listeners = await db.select().from(workflows).where(eq(workflows.triggerType, "error"));
  const targets = errorTargets(run.workflowId, workflow?.errorWorkflowId ?? null, listeners.map((listener) => listener.id));
  for (const target of targets) {
    await insertRunsForWorkflow(target, { body: { workflowId: run.workflowId, workflowName: workflow?.name ?? "", runId, error, tenantId: run.tenantId } }, "error");
  }
  const settings = await getSettings();
  const attempts = run.attempt > 1 ? ` after ${run.attempt} attempts` : "";
  const link = `${resolvePublicUrl(settings.publicUrl)}/workflows/${run.workflowId}/runs/${runId}`;
  const message = `${workflow?.name ?? "A workflow"} failed${attempts}.\n${error ?? "No error message."}\n${link}`;
  if (settings.failureChannel && settings.failureChannelUrl) {
    await postWebhook(settings.failureChannel, settings.failureChannelUrl, { title: "TinkerFlow run failed", text: message }).catch((failure: unknown) => console.error("failure channel failed", failure));
  }
  if (!settings.failureNotifyEmail || !settings.failureNotifyCredentialId) return;
  const [credential] = await db.select().from(credentials).where(eq(credentials.id, settings.failureNotifyCredentialId));
  if (!credential || credential.authType !== "smtp") return;
  const config = (credential.authConfig ?? {}) as { host?: string; port?: number; secure?: boolean; username?: string; from?: string };
  const secret = openSecret(credential.secretCiphertext);
  await sendSmtp({
    host: config.host ?? "",
    port: Number(config.port) || 587,
    secure: Boolean(config.secure),
    username: config.username ?? "",
    password: secret.password ?? "",
    from: config.from ?? config.username ?? "",
    to: settings.failureNotifyEmail,
    subject: `TinkerFlow run failed: ${workflow?.name ?? run.workflowId}`,
    text: message,
  });
}

export async function enqueueDueCrons(now = new Date()): Promise<number> {
  const db = getDb();
  const scheduled = await db.select().from(workflows).where(eq(workflows.triggerType, "cron"));
  let queued = 0;
  for (const workflow of scheduled) {
    if (!workflow.cron || !isCronDue(workflow.cron, now, workflow.lastFiredAt)) continue;
    await insertRunsForWorkflow(workflow.id, { body: { firedAt: now.toISOString() } }, "schedule");
    await db.update(workflows).set({ lastFiredAt: now }).where(eq(workflows.id, workflow.id));
    queued += 1;
  }
  return queued;
}

export async function enqueueDuePolls(now = new Date()): Promise<number> {
  const db = getDb();
  const polled = await db.select().from(workflows).where(eq(workflows.triggerType, "poll"));
  let queued = 0;
  for (const workflow of polled) {
    const interval = Math.max(60, workflow.pollIntervalSeconds || 300) * 1000;
    if (workflow.lastFiredAt && now.getTime() - workflow.lastFiredAt.getTime() < interval) continue;
    let body: unknown = { firedAt: now.toISOString() };
    if (workflow.pollOperationId) {
      try {
        body = await probeOperation(workflow.pollOperationId);
      } catch (error) {
        console.error("poll failed", workflow.name, error instanceof Error ? error.message : error);
        await db.update(workflows).set({ lastFiredAt: now }).where(eq(workflows.id, workflow.id));
        continue;
      }
      const cursor = createHash("sha256").update(JSON.stringify(body)).digest("hex");
      if (cursor === workflow.pollCursor) {
        await db.update(workflows).set({ lastFiredAt: now }).where(eq(workflows.id, workflow.id));
        continue;
      }
      await db.update(workflows).set({ pollCursor: cursor }).where(eq(workflows.id, workflow.id));
    }
    await insertRunsForWorkflow(workflow.id, { body }, "poll");
    await db.update(workflows).set({ lastFiredAt: now }).where(eq(workflows.id, workflow.id));
    queued += 1;
  }
  return queued;
}

export async function enqueueDueMail(now = new Date()): Promise<number> {
  const db = getDb();
  const watched = await db.select().from(workflows).where(eq(workflows.triggerType, "imap"));
  let queued = 0;
  for (const workflow of watched) {
    const interval = Math.max(60, workflow.pollIntervalSeconds || 60) * 1000;
    if (workflow.lastFiredAt && now.getTime() - workflow.lastFiredAt.getTime() < interval) continue;
    await db.update(workflows).set({ lastFiredAt: now }).where(eq(workflows.id, workflow.id));
    if (!workflow.imapCredentialId) continue;
    const [credential] = await db.select().from(credentials).where(eq(credentials.id, workflow.imapCredentialId));
    if (!credential) continue;
    const config = (credential.authConfig ?? {}) as { host?: string; port?: number; username?: string; mailbox?: string; allowPrivateNetwork?: boolean };
    const secret = openSecret(credential.secretCiphertext);
    const messages = await fetchUnseenMail({
      host: config.host ?? "",
      port: Number(config.port) || 993,
      secure: true,
      username: config.username ?? "",
      password: secret.password ?? "",
      mailbox: config.mailbox ?? "INBOX",
      allowPrivateNetwork: config.allowPrivateNetwork === true,
    }).catch((error: unknown) => {
      console.error("imap failed", workflow.name, error instanceof Error ? error.message : error);
      return [];
    });
    for (const message of messages) {
      await insertRunsForWorkflow(workflow.id, { body: message }, "email");
      queued += 1;
    }
  }
  return queued;
}

async function probeOperation(operationId: string): Promise<unknown> {
  const db = getDb();
  const [row] = await db
    .select({
      method: operations.method,
      path: operations.path,
      integrationId: integrations.id,
      baseUrl: integrations.baseUrl,
      allowPrivateNetwork: integrations.allowPrivateNetwork,
      authType: integrations.authType,
      authConfig: integrations.authConfig,
      secretCiphertext: integrations.secretCiphertext,
    })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .where(eq(operations.id, operationId));
  if (!row?.baseUrl) throw new Error("The polled action has no server.");
  const result = await executeRun({
    trigger: { body: {} },
    fetch,
    steps: [
      {
        key: "poll",
        kind: "action",
        method: row.method,
        path: row.path,
        inputTemplate: {},
        integration: {
          id: row.integrationId,
          baseUrl: row.baseUrl,
          allowPrivateNetwork: row.allowPrivateNetwork,
          auth: toRunAuth(row.authType, (row.authConfig ?? {}) as AuthConfig, openSecret(row.secretCiphertext)),
        },
      },
    ],
  });
  if (result.status === "failed") throw new Error(result.error ?? "The polled action failed.");
  return result.steps[0]?.json ?? null;
}
