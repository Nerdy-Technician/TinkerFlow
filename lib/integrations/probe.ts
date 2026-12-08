import type { IntegrationAuth } from "../runner/execute";
import { joinBasePath } from "./health";
import { assertRequestAllowed } from "../runner/ssrf";

export type ProbeReport = { ok: boolean; tone: "ok" | "warn" | "bad"; message: string };

export function describeProbe(status: number | null, error: string | null): ProbeReport {
  if (error) return { ok: false, tone: "bad", message: error };
  if (status == null) return { ok: false, tone: "bad", message: "The server did not answer." };
  if (status >= 200 && status < 300) return { ok: true, tone: "ok", message: `Connected. The server answered HTTP ${status}.` };
  if (status === 401 || status === 403) return { ok: false, tone: "warn", message: `Reached the server, but the credential was refused (HTTP ${status}).` };
  if (status >= 300 && status < 400) return { ok: false, tone: "warn", message: `The server redirected (HTTP ${status}). A redirect does not show that the credential was accepted.` };
  return { ok: false, tone: "warn", message: `Reached the server. It answered HTTP ${status}.` };
}

export function noteResponseKind(report: ProbeReport, contentType: string | null): ProbeReport {
  if (!contentType?.toLowerCase().includes("text/html")) return report;
  return {
    ok: false,
    tone: "warn",
    message: `${report.message} The response is a web page, so this may be a login screen or Cloudflare Access rather than the API.`,
  };
}

export function authHeaders(auth: IntegrationAuth): Headers {
  const headers = new Headers({ accept: "application/json" });
  if (auth.type === "apiKey" && auth.secret) headers.set(auth.header, auth.secret);
  if (auth.type === "basic") headers.set("authorization", `Basic ${Buffer.from(`${auth.username}:${auth.password}`).toString("base64")}`);
  if (auth.type === "bearer" && auth.token) headers.set("authorization", `Bearer ${auth.token}`);
  if (auth.type === "oauth2_authorization_code" && auth.accessToken) headers.set("authorization", `Bearer ${auth.accessToken}`);
  return headers;
}

export async function probeBaseUrl(options: {
  baseUrl: string;
  path?: string | null;
  allowPrivateNetwork: boolean;
  headers: Headers;
  fetchImpl?: typeof fetch;
}): Promise<ProbeReport> {
  let url: URL;
  try {
    url = joinBasePath(options.baseUrl, options.path ?? "");
  } catch {
    return describeProbe(null, "Set a base URL before testing the connection.");
  }
  try {
    await assertRequestAllowed({ requestUrl: url.toString(), baseUrl: options.baseUrl, allowPrivateNetwork: options.allowPrivateNetwork });
  } catch (error) {
    return describeProbe(null, error instanceof Error ? error.message : "That address is blocked.");
  }
  try {
    const response = await (options.fetchImpl ?? fetch)(url, {
      method: "GET",
      headers: options.headers,
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
    });
    const where = options.path ? ` Checked ${options.path}.` : " The spec has no health check, so this only called the server root.";
    return noteResponseKind({ ...describeProbe(response.status, null), message: `${describeProbe(response.status, null).message}${where}` }, response.headers.get("content-type"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network request failed";
    return describeProbe(null, message.includes("timeout") || message.includes("Timeout") ? "The server did not answer within 12 seconds." : message);
  }
}
