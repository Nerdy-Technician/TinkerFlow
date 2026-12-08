import { RequestBlockedError } from "../runner/ssrf";
import { commonSpecPaths, publishedSpecUrl, type CatalogApp } from "./catalog";
import { FetchTooLargeError, guardedFetchText, type FetchedText } from "./fetch";
import { extractSwaggerUiInit, looksLikeHtml, summarizeSpec, type SpecSummary } from "./inspect";

export type ProbeOutcome = "found" | "auth" | "missing" | "html" | "not_spec" | "error";
export type ProbeAttempt = { url: string; outcome: ProbeOutcome; status?: number; detail: string };
export type ProbeResult = {
  ok: boolean;
  specUrl?: string;
  summary?: SpecSummary;
  attempts: ProbeAttempt[];
  host?: { reachable: boolean; detail: string };
};

export type ProbeInput = { host: string; allowPrivateNetwork: boolean; headers?: Record<string, string>; version?: string; fetchImpl?: typeof fetch; resolve?: (hostname: string) => Promise<string> };

export function normalizeHost(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Enter your server's address.");
  const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`);
  if (url.username || url.password) throw new Error("Put credentials in the credential form, not the URL.");
  url.search = "";
  url.hash = "";
  return url.href.replace(/\/+$/, "");
}

function describeError(error: unknown): string {
  if (error instanceof RequestBlockedError || error instanceof FetchTooLargeError) return error.message;
  if (error instanceof Error) {
    const cause = (error as { cause?: { code?: string; message?: string } }).cause ?? (error as { code?: string });
    if (error.name === "TimeoutError") return "Timed out after 15 seconds.";
    if (cause?.code === "ENOTFOUND") return "That hostname does not resolve.";
    if (cause?.code === "ECONNREFUSED") return "Connection refused. Check the port.";
    if (cause?.code?.startsWith("ERR_TLS") || cause?.code === "DEPTH_ZERO_SELF_SIGNED_CERT" || cause?.code === "SELF_SIGNED_CERT_IN_CHAIN" || cause?.code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE")
      return "The TLS certificate is not trusted (self-signed?).";
    return (cause as { message?: string })?.message ?? error.message;
  }
  return "Request failed.";
}

type Classified = { attempt: ProbeAttempt; summary?: SpecSummary; source?: string };

function classify(fetched: FetchedText, format: "openapi" | "proxmox-apidoc" = "openapi"): Classified {
  const base = { url: fetched.url, status: fetched.status };
  if (fetched.status === 401 || fetched.status === 403) return { attempt: { ...base, outcome: "auth", detail: "The server wants a signed-in request. Add an auth header and check again." } };
  if (fetched.status === 404) return { attempt: { ...base, outcome: "missing", detail: "Not found." } };
  if (fetched.status >= 400) return { attempt: { ...base, outcome: "error", detail: `HTTP ${fetched.status}.` } };
  const embedded = fetched.url.endsWith("swagger-ui-init.js") ? extractSwaggerUiInit(fetched.text) : null;
  const source = embedded ?? fetched.text;
  if (!embedded && format === "openapi" && looksLikeHtml(fetched.text, fetched.contentType)) return { attempt: { ...base, outcome: "html", detail: "This is a web page, not the spec file." } };
  const summary = summarizeSpec(source, format);
  if (!summary) return { attempt: { ...base, outcome: "not_spec", detail: "The response is not an OpenAPI or Swagger document." } };
  return { attempt: { ...base, outcome: "found", detail: `${summary.title} ${summary.version} · ${summary.openapi} · ${summary.operations || summary.paths} ${summary.operations ? "operations" : "paths"}` }, summary, source };
}

async function attempt(url: string, input: ProbeInput, allowPrivateNetwork: boolean, headers: Record<string, string> | undefined, format?: "openapi" | "proxmox-apidoc"): Promise<Classified> {
  try {
    return classify(await guardedFetchText(url, { allowPrivateNetwork, headers, fetchImpl: input.fetchImpl, resolve: input.resolve }), format);
  } catch (error) {
    return { attempt: { url, outcome: "error", detail: describeError(error) } };
  }
}

async function checkHost(host: string, input: ProbeInput) {
  try {
    const fetched = await guardedFetchText(host, { allowPrivateNetwork: input.allowPrivateNetwork, maxBytes: 2 * 1024 * 1024, timeoutMs: 8000, fetchImpl: input.fetchImpl, resolve: input.resolve });
    return { reachable: fetched.status < 500, detail: `Responded with HTTP ${fetched.status}.` };
  } catch (error) {
    return { reachable: false, detail: describeError(error) };
  }
}

async function tryPaths(host: string, paths: string[], input: ProbeInput): Promise<ProbeResult> {
  const attempts: ProbeAttempt[] = [];
  for (const path of paths) {
    const url = `${host}${path}`;
    const result = await attempt(url, input, input.allowPrivateNetwork, input.headers);
    attempts.push(result.attempt);
    if (result.attempt.outcome === "found") return { ok: true, specUrl: result.attempt.url, summary: result.summary, attempts };
    if (result.attempt.outcome === "html") {
      const init = await attempt(`${url.replace(/\/+$/, "")}/swagger-ui-init.js`, input, input.allowPrivateNetwork, input.headers);
      if (init.attempt.outcome === "found") {
        attempts.push(init.attempt);
        return { ok: true, specUrl: init.attempt.url, summary: init.summary, attempts };
      }
    }
    if (result.attempt.outcome === "error" && attempts.length === 1 && /resolve|refused|Timed out|TLS|blocked/i.test(result.attempt.detail)) break;
  }
  return { ok: false, attempts };
}

export async function probeCatalogApp(app: CatalogApp, input: ProbeInput): Promise<ProbeResult> {
  const host = normalizeHost(input.host);
  if (app.spec.kind === "hosted") return tryPaths(host, app.spec.paths, input);
  if (app.spec.kind === "inline") {
    const summary = summarizeSpec(JSON.stringify(app.spec.document)) ?? undefined;
    const reach = await checkHost(host, input);
    const specUrl = `pack:${app.slug}`;
    return { ok: Boolean(summary), specUrl, summary, attempts: [{ url: specUrl, outcome: summary ? "found" : "not_spec", detail: "Included with the pack." }], host: reach };
  }
  const specUrl = publishedSpecUrl(app.spec, input.version);
  const [spec, reach] = await Promise.all([attempt(specUrl, input, false, undefined, app.spec.format), checkHost(host, input)]);
  return { ok: spec.attempt.outcome === "found", specUrl, summary: spec.summary, attempts: [spec.attempt], host: reach };
}

export async function probeCustom(input: ProbeInput & { specPath?: string }): Promise<ProbeResult> {
  const host = normalizeHost(input.host);
  const path = input.specPath?.trim();
  if (path && /^https?:\/\//i.test(path)) {
    const result = await attempt(path, input, input.allowPrivateNetwork, input.headers);
    return { ok: result.attempt.outcome === "found", specUrl: result.attempt.url, summary: result.summary, attempts: [result.attempt] };
  }
  return tryPaths(host, path ? [path.startsWith("/") ? path : `/${path}`] : commonSpecPaths, input);
}
