"use server";

import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, scopeAllows, workflowVisible as visibleInScope } from "../auth/scope";
import { ForbiddenError, requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { approvals, integrations, operations, runSteps, runs, tenantMembers, workflowEdges, workflowSteps, workflowVersions, workflows } from "../db/schema";
import { workflowVisible } from "../runs/pools";
import type { Role } from "../auth/roles";
import { insertRunsForWorkflow } from "../runs/queue";
import { validateEdges } from "../workflows/graph";
import { normalizeFolder } from "../workflows/folders";
import { checkSampleBody, readSampleBody } from "../workflows/sample-body";
import { readPortableFile, resolveSteps } from "../workflows/portable";
import { triggerTypes, type FormField, type FormOptions, type WorkflowDraft } from "../workflows/types";
import { parseInputs, parseOutputs } from "../workflows/io";

function cleanFormOptions(options: FormOptions | undefined): FormOptions {
  const access = options?.access === "signed_in" || options?.access === "tenant" ? options.access : "public";
  return {
    title: (options?.title ?? "").trim().slice(0, 120),
    intro: (options?.intro ?? "").trim().slice(0, 500),
    submit: (options?.submit ?? "").trim().slice(0, 40),
    success: (options?.success ?? "").trim().slice(0, 300),
    access,
    wait: options?.wait === true,
  };
}

export async function saveWorkflow(draft: WorkflowDraft) {
  let actor;
  try {
    actor = await requireRole("editor");
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    throw error;
  }
  const name = draft.name.trim();
  if (!name) return { error: "Name the workflow." };
  if (!triggerTypes.includes(draft.triggerType)) return { error: "Choose a trigger." };
  if (draft.triggerType === "cron" && !draft.cron.trim()) return { error: "Add a 5-field cron expression." };
  const formFields = await scopeOptionsWorkflows(draft.formFields ?? [], actor);

  const keys = new Set<string>();
  const steps = [];
  for (const [position, step] of draft.steps.entries()) {
    const stepKey = step.stepKey.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(stepKey)) {
      return { error: `Step ${position + 1} needs a key like fetchTicket.` };
    }
    if (keys.has(stepKey)) return { error: `Step key ${stepKey} is used twice.` };
    keys.add(stepKey);
    const kind = step.kind || "action";
    if (kind === "action" && !step.operationId) return { error: `Step ${stepKey} needs an action.` };
    let config: unknown = {};
    try {
      config = step.config?.trim() ? JSON.parse(step.config) : {};
    } catch {
      return { error: `Step ${stepKey} settings are not JSON.` };
    }
    if (!config || typeof config !== "object" || Array.isArray(config)) return { error: `Step ${stepKey} settings must be a JSON object.` };
    let inputTemplate: unknown;
    try {
      inputTemplate = step.inputTemplate.trim() ? JSON.parse(step.inputTemplate) : {};
    } catch {
      return { error: `Step ${stepKey} input is not JSON.` };
    }
    if (!inputTemplate || typeof inputTemplate !== "object" || Array.isArray(inputTemplate)) {
      return { error: `Step ${stepKey} input must be a JSON object.` };
    }
    let pinned: unknown = null;
    if (step.pinned?.trim()) {
      try {
        pinned = JSON.parse(step.pinned);
      } catch {
        return { error: `Step ${stepKey} sample data is not JSON.` };
      }
    }
    steps.push({
      position,
      stepKey,
      kind,
      operationId: kind === "action" ? step.operationId : null,
      credentialId: step.credentialId || null,
      config,
      inputTemplate,
      posX: Number.isFinite(step.x) ? step.x : null,
      posY: Number.isFinite(step.y) ? step.y : null,
      retries: clampInt(step.retries, 0, 5),
      timeoutMs: step.timeoutMs == null ? 30000 : clampInt(step.timeoutMs, 1000, 120000),
      continueOnError: step.continueOnError === true,
      paginate: step.paginate === true,
      pageStyle: step.pageStyle === "page" || step.pageStyle === "offset" || step.pageStyle === "cursor" ? step.pageStyle : "link",
      pageLimit: clampInt(step.pageLimit ?? 10, 1, 100),
      pageSize: clampInt(step.pageSize ?? 100, 1, 1000),
      pageParam: (step.pageParam ?? "").trim().slice(0, 40),
      keyManual: step.keyManual === true,
      workerLabel: (step.workerLabel ?? "").trim().slice(0, 40),
      pinned,
    });
  }
  const edges = draft.edges.map((edge) => ({ ...edge, from: edge.from.trim(), to: edge.to.trim() }));
  const edgeError = validateEdges(edges, keys);
  if (edgeError) return { error: edgeError };

  const db = getDb();
  const id = draft.id ?? crypto.randomUUID();
  const errorWorkflowId = draft.errorWorkflowId && draft.errorWorkflowId !== id ? draft.errorWorkflowId : null;
  if (errorWorkflowId) {
    const [target] = await db.select({ id: workflows.id, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId }).from(workflows).where(eq(workflows.id, errorWorkflowId));
    if (!target || !visibleInScope(await getScope(actor), target)) return { error: "The error workflow no longer exists. Pick another one." };
  }
  if (draft.id) {
    await db
      .update(workflows)
      .set({
        name,
        triggerType: draft.triggerType,
        cron: draft.triggerType === "cron" ? draft.cron.trim() : null,
        formFields,
        formOptions: cleanFormOptions(draft.formOptions),
        folder: (draft.folder ?? "").trim().slice(0, 80),
        tags: cleanTags(draft.tags),
        isTemplate: draft.isTemplate === true,
        maxConcurrent: clampInt(draft.maxConcurrent, 0, 100),
        webhookResponse: draft.webhookResponse === "step" ? "step" : "immediate",
        pollIntervalSeconds: draft.pollIntervalSeconds == null ? 300 : clampInt(draft.pollIntervalSeconds, 60, 86400),
        pollOperationId: draft.pollOperationId || null,
        imapCredentialId: draft.imapCredentialId || null,
        tenantMode: draft.tenantMode === "one" || draft.tenantMode === "each" ? draft.tenantMode : "none",
        tenantId: draft.tenantMode === "one" ? draft.tenantId || null : null,
        workerLabel: (draft.workerLabel ?? "").trim().slice(0, 40),
        webhookVerify: draft.webhookVerify === "header" || draft.webhookVerify === "hmac" ? draft.webhookVerify : "path",
        webhookHeader: (draft.webhookHeader ?? "").trim().slice(0, 80),
        errorWorkflowId,
        minutesSaved: clampInt(draft.minutesSaved ?? 0, 0, 10080),
        retryAttempts: clampInt(draft.retryAttempts ?? 0, 0, 5),
        retryDelaySeconds: clampInt(draft.retryDelaySeconds ?? 60, 5, 3600),
        inputs: parseInputs(draft.inputs),
        outputs: parseOutputs(draft.outputs),
        updatedAt: new Date(),
      })
      .where(eq(workflows.id, draft.id));
    await db.delete(workflowSteps).where(eq(workflowSteps.workflowId, draft.id));
    await db.delete(workflowEdges).where(eq(workflowEdges.workflowId, draft.id));
  } else {
    await db.insert(workflows).values({
      id,
      name,
      triggerType: draft.triggerType,
      cron: draft.triggerType === "cron" ? draft.cron.trim() : null,
      formFields,
      formOptions: cleanFormOptions(draft.formOptions),
      folder: (draft.folder ?? "").trim().slice(0, 80),
      tags: cleanTags(draft.tags),
      isTemplate: draft.isTemplate === true,
      maxConcurrent: clampInt(draft.maxConcurrent, 0, 100),
      webhookResponse: draft.webhookResponse === "step" ? "step" : "immediate",
      pollIntervalSeconds: draft.pollIntervalSeconds == null ? 300 : clampInt(draft.pollIntervalSeconds, 60, 86400),
      pollOperationId: draft.pollOperationId || null,
      imapCredentialId: draft.imapCredentialId || null,
      tenantMode: draft.tenantMode === "one" || draft.tenantMode === "each" ? draft.tenantMode : "none",
      tenantId: draft.tenantMode === "one" ? draft.tenantId || null : null,
      workerLabel: (draft.workerLabel ?? "").trim().slice(0, 40),
      webhookVerify: draft.webhookVerify === "header" || draft.webhookVerify === "hmac" ? draft.webhookVerify : "path",
      webhookHeader: (draft.webhookHeader ?? "").trim().slice(0, 80),
      errorWorkflowId,
      minutesSaved: clampInt(draft.minutesSaved ?? 0, 0, 10080),
      retryAttempts: clampInt(draft.retryAttempts ?? 0, 0, 5),
      retryDelaySeconds: clampInt(draft.retryDelaySeconds ?? 60, 5, 3600),
      inputs: parseInputs(draft.inputs),
      outputs: parseOutputs(draft.outputs),
      webhookToken: randomBytes(24).toString("base64url"),
    });
  }
  if (steps.length > 0) {
    await db.insert(workflowSteps).values(steps.map((step) => ({ ...step, workflowId: id })));
  }
  if (edges.length > 0) {
    await db.insert(workflowEdges).values(
      edges.map((edge) => ({
        workflowId: id,
        fromKey: edge.from,
        toKey: edge.to,
        onStatus: edge.on,
        port: edge.port ?? "",
        condition: edge.condition?.left?.trim() ? edge.condition : null,
      })),
    );
  }
  await db.insert(workflowVersions).values({
    workflowId: id,
    name,
    snapshot: { name, triggerType: draft.triggerType, cron: draft.cron, formFields, formOptions: cleanFormOptions(draft.formOptions), folder: draft.folder ?? "", tags: cleanTags(draft.tags), steps: draft.steps, edges: draft.edges },
  });
  // Published versions are kept; only plain saves are pruned.
  const old = await db
    .select({ id: workflowVersions.id })
    .from(workflowVersions)
    .where(and(eq(workflowVersions.workflowId, id), eq(workflowVersions.number, 0)))
    .orderBy(workflowVersions.createdAt);
  if (old.length > 30) {
    await db.delete(workflowVersions).where(inArray(workflowVersions.id, old.slice(0, old.length - 30).map((row) => row.id)));
  }
  await recordAudit(actor.email, draft.id ? "workflow.updated" : "workflow.created", name, { id, steps: steps.length });
  redirect(`/workflows/${id}`);
}

// A dropdown may only be filled by a workflow the editor can see, so a tenant-limited editor can't
// expose another tenant's workflow through a public form.
async function scopeOptionsWorkflows(fields: FormField[], actor: { id: string; role: Role }): Promise<FormField[]> {
  const ids = [...new Set(fields.map((field) => field.optionsWorkflowId).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return fields;
  const scope = await getScope(actor);
  const rows = await getDb().select({ id: workflows.id, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId }).from(workflows).where(inArray(workflows.id, ids));
  const allowed = new Set(rows.filter((row) => visibleInScope(scope, row)).map((row) => row.id));
  return fields.map((field) => (field.optionsWorkflowId && !allowed.has(field.optionsWorkflowId) ? { ...field, optionsWorkflowId: "" } : field));
}

function clampInt(value: number | undefined, min: number, max: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

function cleanTags(tags: string[] | undefined) {
  return [...new Set((tags ?? []).map((tag) => tag.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
}

export async function restoreWorkflowVersion(versionId: string) {
  const actor = await requireRole("editor");
  const [version] = await getDb().select().from(workflowVersions).where(eq(workflowVersions.id, versionId));
  if (!version) redirect("/workflows");
  const snapshot = version.snapshot as WorkflowDraft;
  await recordAudit(actor.email, "workflow.restored", version.name, { versionId, workflowId: version.workflowId });
  await saveWorkflow({ ...snapshot, id: version.workflowId, name: snapshot.name || version.name });
}

export async function duplicateWorkflow(workflowId: string) {
  const actor = await requireRole("editor");
  const db = getDb();
  const [source] = await db.select().from(workflows).where(eq(workflows.id, workflowId));
  if (!source) redirect("/workflows");
  const steps = await db.select().from(workflowSteps).where(eq(workflowSteps.workflowId, workflowId));
  const edges = await db.select().from(workflowEdges).where(eq(workflowEdges.workflowId, workflowId));
  const id = crypto.randomUUID();
  const name = source.name.startsWith("Copy of ") ? source.name : `Copy of ${source.name}`;
  await db.transaction(async (tx) => {
    await tx.insert(workflows).values({
      id,
      name,
      triggerType: source.triggerType,
      cron: source.cron,
      formFields: source.formFields,
      formOptions: source.formOptions,
      folder: source.folder,
      tags: source.tags,
      isTemplate: false,
      maxConcurrent: source.maxConcurrent,
      webhookResponse: source.webhookResponse,
      pollIntervalSeconds: source.pollIntervalSeconds,
      pollOperationId: source.pollOperationId,
      imapCredentialId: source.imapCredentialId,
      tenantMode: source.tenantMode,
      tenantId: source.tenantId,
      workerLabel: source.workerLabel,
      webhookVerify: source.webhookVerify,
      webhookHeader: source.webhookHeader,
      errorWorkflowId: source.errorWorkflowId,
      minutesSaved: source.minutesSaved,
      retryAttempts: source.retryAttempts,
      retryDelaySeconds: source.retryDelaySeconds,
      inputs: source.inputs,
      outputs: source.outputs,
      webhookToken: randomBytes(24).toString("base64url"),
    });
    if (steps.length > 0) {
      await tx.insert(workflowSteps).values(
        steps.map((step) => ({
          workflowId: id,
          position: step.position,
          stepKey: step.stepKey,
          kind: step.kind,
          operationId: step.operationId,
          credentialId: step.credentialId,
          config: step.config,
          inputTemplate: step.inputTemplate,
          retries: step.retries,
          timeoutMs: step.timeoutMs,
          continueOnError: step.continueOnError,
          paginate: step.paginate,
          pageStyle: step.pageStyle,
          pageLimit: step.pageLimit,
          pageSize: step.pageSize,
          pageParam: step.pageParam,
          keyManual: step.keyManual,
          workerLabel: step.workerLabel,
          pinned: step.pinned,
          posX: step.posX,
          posY: step.posY,
        })),
      );
    }
    if (edges.length > 0) {
      await tx.insert(workflowEdges).values(
        edges.map((edge) => ({
          workflowId: id,
          fromKey: edge.fromKey,
          toKey: edge.toKey,
          onStatus: edge.onStatus,
          port: edge.port,
          condition: edge.condition,
        })),
      );
    }
  });
  await recordAudit(actor.email, "workflow.duplicated", name, { id, from: workflowId });
  redirect(`/workflows/${id}`);
}

// Only the workflows this user can see in the list: staff limited to tenants can't touch another tenant's.
async function visibleWorkflowIds(actor: { id: string; role: Role }, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const admin = actor.role === "admin";
  const db = getDb();
  const memberships = admin ? [] : (await db.select({ tenantId: tenantMembers.tenantId }).from(tenantMembers).where(eq(tenantMembers.userId, actor.id))).map((row) => row.tenantId);
  const rows = await db.select({ id: workflows.id, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId }).from(workflows).where(inArray(workflows.id, ids));
  return rows.filter((row) => workflowVisible(row, memberships, admin)).map((row) => row.id);
}

export async function deleteWorkflows(formData: FormData) {
  const actor = await requireRole("editor");
  const ids = await visibleWorkflowIds(actor, [...new Set(formData.getAll("id").map((value) => String(value)).filter(Boolean))]);
  if (ids.length === 0) redirect("/workflows?error=Select a workflow to delete");
  const gone = await getDb().delete(workflows).where(inArray(workflows.id, ids)).returning({ name: workflows.name });
  await recordAudit(actor.email, "workflow.deleted", gone.map((row) => row.name).join(", "), { count: gone.length });
  redirect("/workflows");
}

export async function moveWorkflows(formData: FormData) {
  const actor = await requireRole("editor");
  const ids = await visibleWorkflowIds(actor, [...new Set(formData.getAll("id").map((value) => String(value)).filter(Boolean))]);
  const folder = normalizeFolder(String(formData.get("folder") ?? "")).slice(0, 200);
  if (ids.length === 0) redirect("/workflows?error=Select a workflow to move");
  const moved = await getDb().update(workflows).set({ folder }).where(inArray(workflows.id, ids)).returning({ name: workflows.name });
  await recordAudit(actor.email, "workflow.moved", moved.map((row) => row.name).join(", "), { folder, count: moved.length });
  redirect(`/workflows?notice=${encodeURIComponent(`Moved ${moved.length} to ${folder || "no folder"}.`)}`);
}

export async function importWorkflows(formData: FormData) {
  const actor = await requireRole("editor");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) redirect("/workflows?error=Choose a workflow JSON file");
  if (file.size > 2_000_000) redirect("/workflows?error=That file is larger than 2MB");
  let portable;
  try {
    portable = readPortableFile(await file.text());
  } catch (error) {
    redirect(`/workflows?error=${encodeURIComponent(error instanceof Error ? error.message : "Could not read that file")}`);
  }
  const db = getDb();
  const catalog = await db
    .select({ id: operations.id, app: integrations.name, operationId: operations.operationId })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id));
  try {
    await db.transaction(async (tx) => {
      for (const workflow of portable) {
        const resolved = resolveSteps(workflow.steps, catalog);
        const keys = new Set(resolved.map((step) => step.step.stepKey));
        const edgeError = validateEdges(workflow.edges, keys);
        if (edgeError) throw new Error(`${workflow.name}: ${edgeError}`);
        const id = crypto.randomUUID();
        await tx.insert(workflows).values({
          id,
          name: workflow.name,
          triggerType: workflow.triggerType,
          cron: workflow.triggerType === "cron" ? workflow.cron : null,
          folder: workflow.folder ?? "",
          tags: workflow.tags ?? [],
          isTemplate: workflow.isTemplate === true,
          maxConcurrent: workflow.maxConcurrent ?? 0,
          webhookResponse: workflow.webhookResponse === "step" ? "step" : "immediate",
          pollIntervalSeconds: workflow.pollIntervalSeconds ?? 300,
          minutesSaved: clampInt(workflow.minutesSaved ?? 0, 0, 10080),
          webhookToken: randomBytes(24).toString("base64url"),
        });
        if (resolved.length > 0) {
          await tx.insert(workflowSteps).values(
            resolved.map((step, position) => ({
              workflowId: id,
              position,
              stepKey: step.step.stepKey,
              kind: step.step.kind ?? "action",
              operationId: step.operationId,
              config: step.step.config ?? {},
              retries: step.step.retries ?? 0,
              timeoutMs: step.step.timeoutMs ?? 30000,
              continueOnError: step.step.continueOnError === true,
              paginate: step.step.paginate === true,
              inputTemplate: step.step.input,
              posX: step.step.x ?? null,
              posY: step.step.y ?? null,
            })),
          );
        }
        if (workflow.edges.length > 0) {
          await tx.insert(workflowEdges).values(
            workflow.edges.map((edge) => ({
              workflowId: id,
              fromKey: edge.from,
              toKey: edge.to,
              onStatus: edge.on,
              port: edge.port ?? "",
              condition: edge.condition?.left?.trim() ? edge.condition : null,
            })),
          );
        }
      }
    });
  } catch (error) {
    redirect(`/workflows?error=${encodeURIComponent(error instanceof Error ? error.message : "Could not import that file")}`);
  }
  await recordAudit(actor.email, "workflow.imported", "", { count: portable.length });
  redirect(`/workflows?notice=${encodeURIComponent(portable.length === 1 ? "Imported 1 workflow." : `Imported ${portable.length} workflows.`)}`);
}

export async function deleteWorkflow(workflowId: string) {
  const actor = await requireRole("editor");
  const [gone] = await getDb().delete(workflows).where(eq(workflows.id, workflowId)).returning({ name: workflows.name });
  await recordAudit(actor.email, "workflow.deleted", gone?.name ?? workflowId, { id: workflowId });
  redirect("/workflows");
}

export async function retryRun(workflowId: string, runId: string) {
  const actor = await requireRole("operator");
  const db = getDb();
  const [previous] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!previous || previous.workflowId !== workflowId || !scopeAllows(await getScope(actor), previous.tenantId)) redirect(`/workflows/${workflowId}/runs`);
  const [run] = await db
    .insert(runs)
    .values({ workflowId, status: "queued", source: "retry", startedBy: actor.email, tenantId: previous.tenantId, triggerPayload: previous.triggerPayload ?? { body: {} }, useDraft: previous.useDraft })
    .returning();
  if (!run) throw new Error("Run was not queued");
  await db.update(runs).set({ deadLetterAt: null }).where(eq(runs.id, runId));
  await recordAudit(actor.email, "run.started", workflowId, { runId: run.id });
  redirect(`/workflows/${workflowId}/runs/${run.id}`);
}

// Takes a run out of the dead-letter queue without running it again.
export async function dismissDeadLetter(workflowId: string, runId: string) {
  const actor = await requireRole("operator");
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run || run.workflowId !== workflowId || !scopeAllows(await getScope(actor), run.tenantId)) redirect(`/workflows/${workflowId}/runs`);
  await db.update(runs).set({ deadLetterAt: null }).where(eq(runs.id, runId));
  await recordAudit(actor.email, "run.dismissed", workflowId, { runId });
  redirect(`/workflows/${workflowId}/runs/${runId}`);
}

// Copies the saved draft's steps and links onto the workflow as the version triggers run.
export async function publishWorkflow(workflowId: string) {
  const actor = await requireRole("editor");
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.id, workflowId));
  if (!workflow || !visibleInScope(await getScope(actor), workflow)) redirect("/workflows");
  const steps = await db.select().from(workflowSteps).where(eq(workflowSteps.workflowId, workflowId)).orderBy(asc(workflowSteps.position));
  const edges = await db.select().from(workflowEdges).where(eq(workflowEdges.workflowId, workflowId));
  const version = workflow.publishedVersion + 1;
  await db
    .update(workflows)
    .set({
      publishedVersion: version,
      publishedSteps: steps.map((step) => withoutIds(step)),
      publishedEdges: edges.map((edge) => withoutIds(edge)),
      publishedAt: new Date(),
      publishedBy: actor.email,
    })
    .where(eq(workflows.id, workflowId));
  const [saved] = await db.select().from(workflowVersions).where(eq(workflowVersions.workflowId, workflowId)).orderBy(desc(workflowVersions.createdAt)).limit(1);
  if (saved) await db.insert(workflowVersions).values({ workflowId, name: `v${version} published`, number: version, snapshot: saved.snapshot });
  await recordAudit(actor.email, "workflow.published", workflow.name, { id: workflowId, version });
  redirect(`/workflows/${workflowId}`);
}

function withoutIds<T extends { id: string; workflowId: string }>(row: T): Omit<T, "id" | "workflowId"> {
  return Object.fromEntries(Object.entries(row).filter(([key]) => key !== "id" && key !== "workflowId")) as Omit<T, "id" | "workflowId">;
}

// Queued and waiting runs stop at once. A running run stops before its next step.
export async function cancelRun(workflowId: string, runId: string) {
  const actor = await requireRole("operator");
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run || run.workflowId !== workflowId || !scopeAllows(await getScope(actor), run.tenantId)) redirect(`/workflows/${workflowId}/runs`);
  const stopped = await db
    .update(runs)
    .set({ status: "cancelled", cancelledBy: actor.email, cancelRequestedAt: new Date(), finishedAt: new Date(), error: `Cancelled by ${actor.email}` })
    .where(and(eq(runs.id, runId), inArray(runs.status, ["queued", "waiting"])))
    .returning({ id: runs.id });
  if (stopped.length > 0) {
    await db.update(approvals).set({ status: "cancelled", decidedAt: new Date() }).where(and(eq(approvals.runId, runId), eq(approvals.status, "pending")));
  } else {
    await db
      .update(runs)
      .set({ cancelledBy: actor.email, cancelRequestedAt: new Date() })
      .where(and(eq(runs.id, runId), eq(runs.status, "running")));
  }
  await recordAudit(actor.email, "run.cancelled", workflowId, { runId });
  redirect(`/workflows/${workflowId}/runs/${runId}`);
}

export async function retryFromStep(workflowId: string, runId: string, stepKey: string) {
  const actor = await requireRole("operator");
  const db = getDb();
  const [previous] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!previous || previous.workflowId !== workflowId || !scopeAllows(await getScope(actor), previous.tenantId)) redirect(`/workflows/${workflowId}/runs`);
  const prior = await db.select().from(runSteps).where(eq(runSteps.runId, runId)).orderBy(asc(runSteps.position));
  const index = prior.findIndex((step) => step.stepKey === stepKey && step.status === "failed");
  if (index < 0) redirect(`/workflows/${workflowId}/runs/${runId}`);
  const seed: Record<string, { json: unknown }> = {};
  for (const step of prior.slice(0, index)) {
    if (step.status !== "succeeded") continue;
    seed[step.stepKey] = { json: step.output ?? parseBody(step.responseBody) };
  }
  const [run] = await db
    .insert(runs)
    .values({
      workflowId,
      status: "queued",
      source: "retry",
      startedBy: actor.email,
      tenantId: previous.tenantId,
      startStep: stepKey,
      seed,
      triggerPayload: previous.triggerPayload ?? { body: {} },
    })
    .returning();
  if (!run) throw new Error("Run was not queued");
  await recordAudit(actor.email, "run.retried", workflowId, { runId: run.id, stepKey });
  redirect(`/workflows/${workflowId}/runs/${run.id}`);
}

function parseBody(body: string | null) {
  if (!body) return null;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

export async function enqueueManualRun(workflowId: string, formData?: FormData) {
  const actor = await requireRole("operator");
  const sample = formData?.get("sampleBody");
  const problem = typeof sample === "string" ? checkSampleBody(sample) : null;
  if (problem) redirect(`/workflows/${workflowId}?error=${encodeURIComponent(problem)}`);
  // Running from the editor tests the saved draft, even when an older version is published.
  const queued = await insertRunsForWorkflow(workflowId, { body: readSampleBody(sample) }, "manual", actor.id, undefined, { useDraft: true });
  const run = queued[0];
  if (!run) redirect(`/workflows/${workflowId}?error=${encodeURIComponent("This workflow runs for each tenant, and there are no tenants in scope.")}`);
  await recordAudit(actor.email, "run.started", workflowId, { runId: run.id });
  redirect(`/workflows/${workflowId}/runs/${run.id}`);
}
