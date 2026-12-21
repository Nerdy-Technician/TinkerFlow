import type { AiAnswer, AiRequest } from "./ai";
import type { AgentResult, ProposedCall } from "./agent";
import { needsRefresh, parseTokenResponse, type OAuthTokens } from "../oauth/code";
import { redactText, redactValue } from "./redact";
import { branchNodes, orderNodes, runJavaScript, runPython, transformStep } from "./builtin";
import { evaluateCondition, type Condition } from "./condition";
import { followingPage, pageItems, type PageStyle } from "./page";
import { pace } from "./pace";
import { assertRequestAllowed } from "./ssrf";
import { renderTemplate, type TemplateContext } from "./template";

export type IntegrationAuth =
  | { type: "none" }
  | { type: "apiKey"; header: string; secret: string }
  | { type: "basic"; username: string; password: string }
  | { type: "bearer"; token: string }
  | {
      type: "oauth2_client_credentials";
      tokenUrl: string;
      clientId: string;
      clientSecret: string;
      scope?: string;
      audience?: string;
    }
  | {
      type: "oauth2_authorization_code";
      tokenUrl: string;
      clientId: string;
      clientSecret: string;
      accessToken: string;
      refreshToken?: string;
      expiresAt?: number;
    };

export type RunIntegration = {
  id: string;
  baseUrl: string;
  allowPrivateNetwork: boolean;
  ratePerSecond?: number;
  auth: IntegrationAuth;
};

export type RunStep = {
  key: string;
  kind?: string;
  method: string;
  path: string;
  inputTemplate: unknown;
  config?: Record<string, unknown>;
  secret?: Record<string, string>;
  retries?: number;
  timeoutMs?: number;
  continueOnError?: boolean;
  paginate?: boolean;
  pageStyle?: PageStyle;
  pageLimit?: number;
  pageSize?: number;
  pageParam?: string;
  pinned?: unknown;
  integration: RunIntegration | null;
};

export type StoredRequest = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
};

export type StepResult = {
  key: string;
  status: "succeeded" | "failed" | "waiting";
  request: StoredRequest;
  responseStatus: number | null;
  responseBody: string | null;
  json: unknown;
  error: string | null;
  durationMs: number;
};

export type RunEdge = {
  from: string;
  to: string;
  on: "success" | "failure" | "always";
  port?: string;
  condition?: Condition | null;
};

export type RunResult = {
  status: "succeeded" | "failed" | "waiting" | "cancelled";
  steps: StepResult[];
  error: string | null;
  waitKey?: string;
};

const MAX_BODY = 256 * 1024;

type StepInput = {
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  body?: unknown;
};

type RunOptions = {
  trigger: { body?: unknown };
  steps: RunStep[];
  edges?: RunEdge[];
  fetch: typeof fetch;
  resolve?: (hostname: string) => Promise<string>;
  now?: () => number;
  onTokens?: (integrationId: string, tokens: OAuthTokens) => Promise<void>;
  vars?: Record<string, string>;
  secretValues?: string[];
  depth?: number;
  runWorkflow?: (workflowId: string, input: unknown, depth: number) => Promise<unknown>;
  sendEmail?: (message: { to: string; subject: string; text: string; credentialId?: string }) => Promise<void>;
  store?: (record: { op: "get" | "set" | "delete"; key: string; value: unknown }) => Promise<unknown>;
  sendWebhook?: (message: { credentialId: string; title: string; text: string }) => Promise<void>;
  runSsh?: (command: { host: string; port: number; username: string; privateKey: string; command: string; allowPrivateNetwork: boolean }) => Promise<string>;
  querySql?: (query: { connectionString: string; sql: string; params: unknown[]; allowPrivateNetwork: boolean }) => Promise<unknown>;
  completeAi?: (prompt: AiRequest & { allowPrivateNetwork?: boolean }) => Promise<AiAnswer>;
  onResponse?: (response: { status: number; body: unknown }) => void | Promise<void>;
  seed?: Record<string, { json: unknown }>;
  startAt?: string;
  done?: string[];
  decisions?: Record<string, "approved" | "rejected">;
  // Agent steps: think with read-only actions, propose changes, run the approved ones.
  runAgent?: (request: { stepKey: string; config: Record<string, unknown>; goal: string; system: string }) => Promise<AgentResult>;
  runProposals?: (calls: ProposedCall[]) => Promise<{ label: string; ok: boolean; result: unknown }[]>;
  proposals?: Record<string, ProposedCall[]>;
  // Checked before each step, including each pass of a loop. A step already running finishes first.
  cancelled?: () => boolean | Promise<boolean>;
};

const CANCELLED = "Cancelled before the next step";

// What a run returns is what gets stored, so every step's output, body and
// error is redacted here. Steps inside the run still see the real values.
export async function executeRun(options: RunOptions): Promise<RunResult> {
  const tokens = new Map<string, string>();
  const result = await runGraph(options, tokens);
  // Secret variables, every credential a step was given, and any OAuth token fetched during the run.
  const secrets = [
    ...(options.secretValues ?? []),
    ...options.steps.flatMap((step) => [...secretsOf(step.integration ?? null), ...Object.values(step.secret ?? {})]),
    ...tokens.values(),
  ].filter((value) => typeof value === "string" && value.length >= 3);
  if (secrets.length === 0) return result;
  return {
    ...result,
    error: result.error == null ? result.error : redactText(result.error, secrets),
    steps: result.steps.map((step) => ({
      ...step,
      json: redactValue(step.json, secrets),
      responseBody: step.responseBody == null ? step.responseBody : redactText(step.responseBody, secrets),
      error: step.error == null ? step.error : redactText(step.error, secrets),
    })),
  };
}

async function runGraph(options: RunOptions, tokens: Map<string, string>): Promise<RunResult> {
  const context: TemplateContext = { trigger: options.trigger, steps: { ...(options.seed ?? {}) }, vars: options.vars ?? {} };
  const steps: StepResult[] = [];
  const run = (step: RunStep) => attemptStep(step, context, tokens, options);
  const stopRequested = async () => (options.cancelled ? Boolean(await options.cancelled()) : false);

  if (!options.edges || options.edges.length === 0) {
    const start = options.startAt ? Math.max(0, options.steps.findIndex((step) => step.key === options.startAt)) : 0;
    for (const step of options.steps.slice(start)) {
      if (await stopRequested()) return { status: "cancelled", steps, error: CANCELLED };
      const result = await run(step);
      steps.push(result);
      if (result.status === "waiting") return { status: "waiting", steps, error: null, waitKey: step.key };
      if (result.status === "failed") return { status: "failed", steps, error: result.error };
    }
    return { status: "succeeded", steps, error: null };
  }

  const byKey = new Map(options.steps.map((step) => [step.key, step]));
  const CANCEL = Symbol("cancel");
  const done = new Set<string>();
  // Join steps set to wait for every branch sit here until all their sources have run.
  const joins = new Set<string>();
  const releaseJoins = (force: boolean) => {
    for (const join of joins) {
      const sources = incomingSources(options.edges ?? [], join);
      if (!force && !sources.every((source) => source === "trigger" || done.has(source))) continue;
      joins.delete(join);
      queue.push(join);
      if (force) return;
    }
  };
  const queue: string[] = [];
  const follow = (from: string, outcome: "succeeded" | "failed" | "trigger", result?: StepResult) => {
    let handled = false;
    const step = byKey.get(from);
    const kind = step?.kind ?? "action";
    const matched = kind === "switch" || kind === "approval" ? String((result?.json as { matched?: string } | undefined)?.matched ?? "default") : "";
    const outgoing = (options.edges ?? []).filter((edge) => edge.from === from);
    const approvalPorts = kind === "approval" && outgoing.some((edge) => (edge.port ?? "") !== "");
    for (const edge of options.edges ?? []) {
      if (edge.from !== from) continue;
      const port = edge.port ?? "";
      if (kind === "loop" && port === "each") continue;
      if (kind === "switch" && port !== matched) continue;
      if (approvalPorts && port !== matched) continue;
      const matches =
        outcome === "trigger" || edge.on === "always" || (edge.on === "success") === (outcome === "succeeded");
      if (!matches) continue;
      if (outcome === "failed") handled = true;
      if (!evaluateCondition(edge.condition, context) || done.has(edge.to) || queue.includes(edge.to)) continue;
      if (waitsForAll(byKey.get(edge.to))) joins.add(edge.to);
      else queue.push(edge.to);
    }
    return handled;
  };

  const runOne = async (key: string) => {
    const step = byKey.get(key);
    if (!step || done.has(key)) return null;
    if ((step.kind ?? "action") === "loop") {
      for (const bodyKey of branchNodes(options.edges ?? [], key, "each")) done.add(bodyKey);
    }
    done.add(key);
    const result = await run(step);
    steps.push(result);
    if ((step.kind ?? "action") === "loop" && result.status === "succeeded") {
      const items = Array.isArray(result.json) ? result.json : [];
      const body = orderNodes(branchNodes(options.edges ?? [], key, "each"), options.edges ?? []);
      const { batchSize, concurrency } = loopSettings(step.config);
      const passes = batchSize > 1 ? chunk(items, batchSize) : items;
      const collected: unknown[] = new Array(passes.length);
      let failure: StepResult | null = null;
      let cancelled = false;
      let next = 0;
      let lastPass: TemplateContext | null = null;
      // Each pass gets its own copy of the context, so passes running side by side don't see each other's steps.
      const worker = async () => {
        while (next < passes.length && !failure && !cancelled) {
          const index = next++;
          if (await stopRequested()) {
            cancelled = true;
            return;
          }
          const pass: TemplateContext = { ...context, steps: { ...context.steps }, item: passes[index] };
          let last: unknown = passes[index];
          for (const bodyKey of body) {
            const bodyStep = byKey.get(bodyKey);
            if (!bodyStep) continue;
            const bodyResult = await attemptStep(bodyStep, pass, tokens, options);
            steps.push(bodyResult);
            last = bodyResult.json;
            if (bodyResult.status === "failed") {
              failure ??= bodyResult;
              return;
            }
          }
          collected[index] = last;
          if (index === passes.length - 1) lastPass = pass;
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, passes.length)) }, worker));
      if (failure) return failure;
      if (cancelled) return CANCEL;
      // Later steps that read a body step see its result from the last pass, as before.
      const finalPass = lastPass as TemplateContext | null;
      if (finalPass) for (const bodyKey of body) if (finalPass.steps?.[bodyKey]) context.steps![bodyKey] = finalPass.steps[bodyKey];
      result.json = collected;
      context.steps![key] = { json: collected, status: undefined };
    }
    return result;
  };

  if (options.startAt) {
    for (const key of options.done ?? []) done.add(key);
    if (!done.has(options.startAt)) queue.push(options.startAt);
  } else {
    follow("trigger", "trigger");
  }
  while (queue.length > 0 || joins.size > 0) {
    releaseJoins(false);
    // Nothing else can run, so any branch a join still waits on was skipped: let the join go ahead.
    if (queue.length === 0) releaseJoins(true);
    if (await stopRequested()) return { status: "cancelled", steps, error: CANCELLED };
    const key = queue.shift()!;
    const result = await runOne(key);
    if (result === CANCEL) return { status: "cancelled", steps, error: CANCELLED };
    if (!result) continue;
    if (result.status === "waiting") return { status: "waiting", steps, error: null, waitKey: key };
    const handled = follow(key, result.status, result);
    if (result.status === "failed" && !handled) return { status: "failed", steps, error: result.error };
  }
  return { status: "succeeded", steps, error: null };
}

async function attemptStep(step: RunStep, context: TemplateContext, tokens: Map<string, string>, options: RunOptions): Promise<StepResult> {
  if (step.pinned !== undefined) {
    context.steps![step.key] = { json: step.pinned };
    return {
      key: step.key,
      status: "succeeded",
      request: { method: "PIN", url: "pinned", headers: {} },
      responseStatus: null,
      responseBody: null,
      json: step.pinned,
      error: null,
      durationMs: 0,
    };
  }
  const attempts = Math.min(5, Math.max(0, step.retries ?? 0)) + 1;
  const timeoutMs = Math.min(120_000, Math.max(1000, step.timeoutMs ?? 30_000));
  let last: StepResult | null = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const fetchWithTimeout: typeof fetch = (url, init) => options.fetch(url, { ...init, signal: controller.signal });
    try {
      last = await runStep(step, context, tokens, { ...options, fetch: fetchWithTimeout });
    } catch (error) {
      last = {
        key: step.key,
        status: "failed",
        request: { method: step.kind ?? "action", url: step.path || step.kind || "step", headers: {} },
        responseStatus: null,
        responseBody: null,
        json: null,
        error: error instanceof Error ? error.message : "Step failed",
        durationMs: 0,
      };
    } finally {
      clearTimeout(timer);
    }
    if (last.status === "succeeded" || last.status === "waiting" || attempt === attempts) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(4000, 400 * attempt)));
  }
  if (last && last.status === "failed" && step.continueOnError) {
    return { ...last, status: "succeeded", error: null, json: { continued: true, error: last.error, body: last.json } };
  }
  return last!;
}

async function runStep(
  step: RunStep,
  context: TemplateContext,
  tokens: Map<string, string>,
  options: RunOptions,
): Promise<StepResult> {
  const clock = options.now ?? Date.now;
  const startedAt = clock();
  const extra = (options.secretValues ?? []).filter((value) => value.length >= 3);
  const timed = (result: Omit<StepResult, "durationMs">): StepResult => {
    context.steps![step.key] = { json: result.json, status: result.responseStatus ?? undefined };
    return { ...result, durationMs: clock() - startedAt };
  };

  const kind = step.kind ?? "action";
  if (kind === "agent") {
    const request = { method: "AGENT", url: "agent", headers: {} };
    const decision = options.decisions?.[step.key];
    try {
      if (decision === "rejected") {
        return timed({ key: step.key, status: "failed", request, responseStatus: null, responseBody: null, json: { approved: false }, error: "The proposed changes were rejected." });
      }
      if (decision === "approved") {
        if (!options.runProposals) throw new Error("Approved changes can't run here.");
        const results = await options.runProposals(options.proposals?.[step.key] ?? []);
        const failed = results.filter((result) => !result.ok);
        return timed({
          key: step.key,
          status: failed.length > 0 ? "failed" : "succeeded",
          request,
          responseStatus: null,
          responseBody: null,
          json: { approved: true, results },
          error: failed.length > 0 ? `${failed.length} of ${results.length} approved changes failed: ${failed.map((result) => result.label).join(", ")}` : null,
        });
      }
      if (!options.runAgent) throw new Error("The agent step isn't available in this run.");
      const config = step.config ?? {};
      const outcome = await options.runAgent({
        stepKey: step.key,
        config,
        goal: String(renderTemplate(config.goal ?? "", context) ?? ""),
        system: config.system ? String(renderTemplate(config.system, context) ?? "") : "",
      });
      // Nothing to change: done. Otherwise wait for a person to approve the proposals.
      return timed({
        key: step.key,
        status: outcome.proposed.length > 0 ? "waiting" : "succeeded",
        request,
        responseStatus: null,
        responseBody: null,
        json: { summary: outcome.summary, proposed: outcome.proposed, calls: outcome.calls, waiting: outcome.proposed.length > 0 },
        error: null,
      });
    } catch (error) {
      return timed({ key: step.key, status: "failed", request, responseStatus: null, responseBody: null, json: null, error: error instanceof Error ? error.message : "The agent failed." });
    }
  }
  if (kind === "approval") {
    const decision = options.decisions?.[step.key];
    if (!decision) {
      return timed({
        key: step.key,
        status: "waiting",
        request: { method: "APPROVAL", url: "approval", headers: {} },
        responseStatus: null,
        responseBody: null,
        json: { waiting: true },
        error: null,
      });
    }
    const approved = decision === "approved";
    return timed({
      key: step.key,
      status: approved ? "succeeded" : "failed",
      request: { method: "APPROVAL", url: "approval", headers: {} },
      responseStatus: null,
      responseBody: null,
      json: { approved, matched: decision },
      error: approved ? null : "Rejected",
    });
  }
  if (kind !== "action") {
    try {
      const json = await runKind(kind, step, context, options);
      return timed({
        key: step.key,
        status: "succeeded",
        request: { method: kind.toUpperCase(), url: kind, headers: {} },
        responseStatus: null,
        responseBody: null,
        json,
        error: null,
      });
    } catch (error) {
      return timed(failedStep(step, new URL("http://step.invalid"), new Headers(), undefined, extra, error instanceof Error ? error.message : "Step failed"));
    }
  }
  if (!step.integration) {
    return timed(failedStep(step, new URL("http://step.invalid"), new Headers(), undefined, extra, "This action is missing its app."));
  }

  const rendered = renderTemplate(step.inputTemplate, context) as StepInput;
  const url = buildUrl(step.integration.baseUrl, step.path, rendered);
  const headers = new Headers();
  for (const [key, value] of Object.entries(rendered.headers ?? {})) {
    if (value != null) headers.set(key, String(value));
  }
  let body: string | undefined;
  if (rendered.body !== undefined && !["GET", "HEAD"].includes(step.method.toUpperCase())) {
    body = typeof rendered.body === "string" ? rendered.body : JSON.stringify(rendered.body);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
  }

  try {
    await assertRequestAllowed({
      requestUrl: url.toString(),
      baseUrl: step.integration.baseUrl,
      allowPrivateNetwork: step.integration.allowPrivateNetwork,
      resolve: options.resolve,
    });
    await applyAuth(step.integration, headers, tokens, options);
  } catch (error) {
    return timed(failedStep(step, url, headers, body, extra, error instanceof Error ? error.message : "Request was blocked"));
  }

  let response: Response;
  try {
    if (step.integration) await pace(step.integration.id, step.integration.ratePerSecond ?? 0);
    response = await options.fetch(url, { method: step.method.toUpperCase(), headers, body });
  } catch (error) {
    return timed(failedStep(step, url, headers, body, extra, error instanceof Error ? error.message : "Network request failed"));
  }

  const rawBody = (await response.text()).slice(0, MAX_BODY);
  const responseBody = redactText(rawBody, extra);
  const succeeded = response.status >= 200 && response.status < 300;
  let json = parseJson(rawBody);
  if (succeeded && step.paginate && step.method.toUpperCase() === "GET") {
    json = await collectPages(url, response.headers.get("link"), json, headers, step, options);
  }
  return timed({
    key: step.key,
    status: succeeded ? "succeeded" : "failed",
    request: redactRequest(step, url, headers, body, extra),
    responseStatus: response.status,
    responseBody,
    json,
    error: succeeded ? null : `HTTP ${response.status}`,
  });
}

async function collectPages(start: URL, link: string | null, first: unknown, headers: Headers, step: RunStep, options: RunOptions) {
  const items = pageItems(first);
  const limit = Math.min(100, Math.max(1, step.pageLimit ?? 10));
  const style = step.pageStyle ?? "link";
  const named = step.pageParam || undefined;
  const pageRequest = {
    style,
    size: step.pageSize ?? 100,
    pageParam: style === "page" ? named : undefined,
    offsetParam: style === "offset" ? named : undefined,
    cursorParam: style === "cursor" ? named : undefined,
  };
  let next = followingPage(first, link, start, pageRequest);
  for (let page = 1; page < limit && next && items.length < 2000; page += 1) {
    const url = new URL(next);
    await assertRequestAllowed({
      requestUrl: url.toString(),
      baseUrl: step.integration?.baseUrl || url.origin,
      allowPrivateNetwork: step.integration?.allowPrivateNetwork ?? false,
      resolve: options.resolve,
    });
    if (step.integration) await pace(step.integration.id, step.integration.ratePerSecond ?? 0);
    const response = await options.fetch(url, { method: "GET", headers });
    const raw = (await response.text()).slice(0, MAX_BODY);
    if (response.status < 200 || response.status >= 300) break;
    const json = parseJson(raw);
    items.push(...pageItems(json));
    next = followingPage(json, response.headers.get("link"), url, pageRequest);
  }
  return items.slice(0, 2000);
}

async function runKind(kind: string, step: RunStep, context: TemplateContext, options: RunOptions): Promise<unknown> {
  const config = step.config ?? {};
  if (kind === "code") {
    const source = String(config.source ?? "");
    const input = { trigger: context.trigger?.body, steps: context.steps, item: context.item };
    return String(config.language ?? "javascript") === "python" ? runPython(source, input, context.item) : runJavaScript(source, input, context.item);
  }
  if (kind === "respond") {
    const status = Number(renderTemplate(config.status ?? 200, context)) || 200;
    const body = renderTemplate(config.body ?? "", context);
    await options.onResponse?.({ status, body });
    return { status, body };
  }
  if (kind === "wait") {
    const seconds = Math.min(30, Math.max(0, Number(renderTemplate(config.seconds ?? 0, context)) || 0));
    if (seconds > 0) await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    return { waited: seconds };
  }
  if (kind === "http") return requestHttp(config, context, options);
  if (kind === "join") {
    const sources = incomingSources(options.edges ?? [], step.key).filter((source) => source !== "trigger" && context.steps?.[source] !== undefined);
    return Object.fromEntries(sources.map((source) => [source, context.steps?.[source]?.json]));
  }
  if (kind === "workflow") {
    if (!options.runWorkflow) throw new Error("Sub-workflows are not available in this run.");
    if ((options.depth ?? 0) >= 5) throw new Error("A workflow called itself too many times.");
    const workflowId = String(renderTemplate(config.workflowId ?? "", context) ?? "");
    if (!workflowId) throw new Error("Choose a workflow to run.");
    return options.runWorkflow(workflowId, renderTemplate(config.input ?? {}, context), (options.depth ?? 0) + 1);
  }
  if (kind === "email") {
    if (!options.sendEmail) throw new Error("Email is not available in this run.");
    const to = String(renderTemplate(config.to ?? "", context) ?? "");
    const subject = String(renderTemplate(config.subject ?? "", context) ?? "");
    const text = String(renderTemplate(config.text ?? "", context) ?? "");
    await options.sendEmail({ to, subject, text, credentialId: String(config.credentialId ?? "") });
    return { to, subject };
  }
  if (kind === "store") {
    if (!options.store) throw new Error("The data store is not available in this run.");
    const op = config.op === "set" || config.op === "delete" ? config.op : "get";
    const key = String(renderTemplate(config.key ?? "", context) ?? "").trim();
    const value = renderTemplate(config.value ?? null, context);
    return options.store({ op, key, value });
  }
  if (kind === "notify") {
    if (!options.sendWebhook) throw new Error("Webhooks are not available in this run.");
    const title = String(renderTemplate(config.title ?? "", context) ?? "");
    const text = String(renderTemplate(config.text ?? "", context) ?? "");
    const credentialId = String(config.credentialId ?? "");
    await options.sendWebhook({ credentialId, title, text });
    return { title };
  }
  if (kind === "ssh") {
    if (!options.runSsh) throw new Error("SSH is not available in this run.");
    const output = await options.runSsh({
      host: String(renderTemplate(config.host ?? "", context) ?? ""),
      port: Number(renderTemplate(config.port ?? 22, context)) || 22,
      username: String(renderTemplate(config.username ?? "", context) ?? ""),
      privateKey: step.secret?.privateKey ?? "",
      command: String(renderTemplate(config.command ?? "", context) ?? ""),
      allowPrivateNetwork: config.allowPrivateNetwork === true,
    });
    return { output };
  }
  if (kind === "sql") {
    if (!options.querySql) throw new Error("Database queries are not available in this run.");
    const rows = await options.querySql({
      connectionString: step.secret?.connectionString ?? "",
      sql: String(config.query ?? ""),
      params: Array.isArray(renderTemplate(config.params ?? [], context)) ? (renderTemplate(config.params ?? [], context) as unknown[]) : [],
      allowPrivateNetwork: config.allowPrivateNetwork === true,
    });
    return rows;
  }
  if (kind === "ai") {
    if (!options.completeAi) throw new Error("The AI step is not available in this run.");
    const schema = config.schema && typeof config.schema === "object" && !Array.isArray(config.schema) ? (config.schema as Record<string, unknown>) : null;
    const answer = await options.completeAi({
      provider: config.provider === "openai" ? "openai" : "anthropic",
      apiKey: step.secret?.apiKey ?? "",
      model: String(renderTemplate(config.model ?? "", context) ?? ""),
      prompt: String(renderTemplate(config.prompt ?? "", context) ?? ""),
      system: config.system ? String(renderTemplate(config.system, context) ?? "") : undefined,
      schema,
      baseUrl: config.baseUrl ? String(config.baseUrl) : undefined,
      allowPrivateNetwork: config.allowPrivateNetwork === true,
    });
    // With a schema, later steps read the fields directly: {{steps.classify.json.category}}.
    return schema ? { ...(answer.json && typeof answer.json === "object" ? answer.json : { value: answer.json }), _text: answer.text, _model: answer.model } : { text: answer.text, model: answer.model };
  }
  return transformStep(kind, config, context);
}

async function requestHttp(config: Record<string, unknown>, context: TemplateContext, options: RunOptions): Promise<unknown> {
  const method = String(renderTemplate(config.method ?? "GET", context) ?? "GET").toUpperCase();
  const rawUrl = String(renderTemplate(config.url ?? "", context) ?? "");
  const url = new URL(rawUrl);
  const headers = new Headers();
  const renderedHeaders = renderTemplate(config.headers ?? {}, context);
  if (renderedHeaders && typeof renderedHeaders === "object" && !Array.isArray(renderedHeaders)) {
    for (const [key, value] of Object.entries(renderedHeaders)) if (value != null) headers.set(key, String(value));
  }
  let body: string | undefined;
  if (!["GET", "HEAD"].includes(method) && config.body !== undefined) {
    const rendered = renderTemplate(config.body, context);
    body = typeof rendered === "string" ? rendered : JSON.stringify(rendered);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
  }
  await assertRequestAllowed({
    requestUrl: url.toString(),
    baseUrl: url.origin,
    allowPrivateNetwork: config.allowPrivateNetwork === true,
    resolve: options.resolve,
  });
  const response = await options.fetch(url, { method, headers, body });
  const text = (await response.text()).slice(0, MAX_BODY);
  if (response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response.status}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function buildUrl(baseUrl: string, path: string, input: StepInput): URL {
  const url = new URL(baseUrl);
  const prefix = url.pathname.replace(/\/$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  let pathname = `${prefix}${suffix}`;
  for (const [key, value] of Object.entries(input.path ?? {})) {
    pathname = pathname.replaceAll(`{${key}}`, encodeURIComponent(value == null ? "" : String(value)));
  }
  url.pathname = pathname;
  url.search = "";
  for (const [key, value] of Object.entries(input.query ?? {})) {
    if (value != null) url.searchParams.set(key, String(value));
  }
  return url;
}

async function applyAuth(
  integration: RunIntegration,
  headers: Headers,
  tokens: Map<string, string>,
  options: Pick<RunOptions, "fetch" | "resolve" | "now" | "onTokens">,
) {
  const auth = integration.auth;
  if (auth.type === "none") return;
  if (auth.type === "oauth2_authorization_code") {
    let token = tokens.get(integration.id);
    if (!token) {
      token = auth.accessToken;
      const now = (options.now ?? Date.now)();
      if (needsRefresh(auth, now)) {
        await assertRequestAllowed({
          requestUrl: auth.tokenUrl,
          baseUrl: auth.tokenUrl,
          allowPrivateNetwork: integration.allowPrivateNetwork,
          resolve: options.resolve,
        });
        const response = await options.fetch(auth.tokenUrl, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: auth.refreshToken ?? "",
            client_id: auth.clientId,
            client_secret: auth.clientSecret,
          }),
        });
        if (!response.ok) throw new Error(`Token refresh failed with HTTP ${response.status}. Reconnect the app.`);
        const refreshed = parseTokenResponse(await response.json(), now, auth.refreshToken);
        await options.onTokens?.(integration.id, refreshed);
        token = refreshed.accessToken;
      }
      if (!token) throw new Error("This app is not connected yet. Use Connect on the app page.");
      tokens.set(integration.id, token);
    }
    headers.set("authorization", `Bearer ${token}`);
    return;
  }
  // A blank key or token means "no auth" (public ntfy topics, Healthchecks pings), not an empty header.
  if (auth.type === "apiKey") {
    if (auth.secret) headers.set(auth.header, auth.secret);
    return;
  }
  if (auth.type === "bearer") {
    if (auth.token) headers.set("authorization", `Bearer ${auth.token}`);
    return;
  }
  if (auth.type === "basic") {
    headers.set("authorization", `Basic ${Buffer.from(`${auth.username}:${auth.password}`).toString("base64")}`);
    return;
  }

  let token = tokens.get(integration.id);
  if (!token) {
    await assertRequestAllowed({
      requestUrl: auth.tokenUrl,
      baseUrl: auth.tokenUrl,
      allowPrivateNetwork: integration.allowPrivateNetwork,
      resolve: options.resolve,
    });
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: auth.clientId,
      client_secret: auth.clientSecret,
    });
    if (auth.scope) body.set("scope", auth.scope);
    if (auth.audience) body.set("audience", auth.audience);
    const response = await options.fetch(auth.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!response.ok) throw new Error(`Token request failed with HTTP ${response.status}`);
    const payload = (await response.json()) as { access_token?: string };
    if (!payload.access_token) throw new Error("Token response did not include access_token");
    token = payload.access_token;
    tokens.set(integration.id, token);
  }
  headers.set("authorization", `Bearer ${token}`);
}

function redactRequest(step: RunStep, url: URL, headers: Headers, body: string | undefined, extra: string[]): StoredRequest {
  const secrets = [...secretsOf(step.integration), ...extra, ...(step.secret ? Object.values(step.secret) : [])];
  const redacted: Record<string, string> = {};
  headers.forEach((value, key) => {
    const apiKey = step.integration?.auth.type === "apiKey" ? step.integration.auth.header : null;
    const displayKey = apiKey && key.toLowerCase() === apiKey.toLowerCase() ? apiKey : key;
    const sensitive =
      key.toLowerCase() === "authorization" ||
      displayKey === apiKey ||
      secrets.some((secret) => secret && value.includes(secret));
    redacted[displayKey] = sensitive ? "***" : value;
  });
  return {
    method: step.method.toUpperCase(),
    url: redactText(url.toString(), extra.flatMap((value) => [value, encodeURIComponent(value)])),
    headers: redacted,
    body: body ? redactText(body, secrets) : undefined,
  };
}

function failedStep(
  step: RunStep,
  url: URL,
  headers: Headers,
  body: string | undefined,
  extra: string[],
  error: string,
): Omit<StepResult, "durationMs"> {
  return {
    key: step.key,
    status: "failed",
    request: redactRequest(step, url, headers, body, extra),
    responseStatus: null,
    responseBody: null,
    json: null,
    error,
  };
}

function secretsOf(integration: RunIntegration | null): string[] {
  if (!integration) return [];
  const auth = integration.auth;
  if (auth.type === "apiKey") return [auth.secret];
  if (auth.type === "bearer") return [auth.token];
  if (auth.type === "basic") return [auth.password];
  if (auth.type === "oauth2_client_credentials") return [auth.clientSecret];
  if (auth.type === "oauth2_authorization_code") return [auth.clientSecret, auth.accessToken, auth.refreshToken ?? ""];
  return [];
}


function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function incomingSources(edges: RunEdge[], key: string): string[] {
  return [...new Set(edges.filter((edge) => edge.to === key).map((edge) => edge.from))];
}

function waitsForAll(step: RunStep | undefined): boolean {
  return (step?.kind ?? "action") === "join" && (step?.config as { mode?: string } | undefined)?.mode !== "any";
}

export function loopSettings(config: Record<string, unknown> | undefined): { batchSize: number; concurrency: number } {
  const whole = (value: unknown, max: number) => Math.min(max, Math.max(1, Math.floor(Number(value) || 1)));
  return { batchSize: whole(config?.batchSize, 1000), concurrency: whole(config?.concurrency, 10) };
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}
