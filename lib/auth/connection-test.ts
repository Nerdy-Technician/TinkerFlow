import type { LdapConnection, LdapSettings } from "./ldap";

export type ConnectionCheck = { ok: boolean; detail: string };

function reason(error: unknown) {
  return error instanceof Error ? error.message : "unknown error";
}

// Binds with the service account (or anonymously) and reads the search base, without signing anyone in.
export async function checkLdap(settings: LdapSettings, connect: () => LdapConnection): Promise<ConnectionCheck> {
  if (!settings.url || !settings.searchBase) return { ok: false, detail: "Enter the server URL and search base." };
  const connection = connect();
  try {
    try {
      if (settings.bindDn) await connection.bind(settings.bindDn, settings.bindPassword);
    } catch (error) {
      return { ok: false, detail: `The server refused the bind DN or password: ${reason(error)}` };
    }
    try {
      await connection.search(settings.searchBase, "(objectClass=*)", ["dn"]);
    } catch (error) {
      return { ok: false, detail: `Connected, but couldn't read ${settings.searchBase}: ${reason(error)}` };
    }
    return { ok: true, detail: `Connected as ${settings.bindDn || "anonymous"} and read ${settings.searchBase}.` };
  } finally {
    await connection.unbind().catch(() => {});
  }
}

export async function checkOidc(issuer: string, fetchText: typeof fetch): Promise<ConnectionCheck> {
  const trimmed = issuer.trim();
  if (!trimmed) return { ok: false, detail: "Enter the issuer URL." };
  const url = `${trimmed.replace(/\/+$/, "")}/.well-known/openid-configuration`;
  let response: Response;
  try {
    response = await fetchText(url);
  } catch (error) {
    return { ok: false, detail: `Couldn't reach ${url}: ${reason(error)}` };
  }
  if (!response.ok) return { ok: false, detail: `${url} answered HTTP ${response.status}. Check the issuer URL.` };
  let document: { issuer?: unknown; authorization_endpoint?: unknown };
  try {
    document = (await response.json()) as typeof document;
  } catch {
    return { ok: false, detail: `${url} isn't an OpenID discovery document.` };
  }
  if (typeof document.authorization_endpoint !== "string") return { ok: false, detail: `${url} isn't an OpenID discovery document.` };
  if (typeof document.issuer === "string" && document.issuer.replace(/\/+$/, "") !== trimmed.replace(/\/+$/, "")) {
    return { ok: false, detail: `The provider calls itself ${document.issuer}. Use exactly that as the issuer.` };
  }
  return { ok: true, detail: `Found the identity provider at ${trimmed}.` };
}

// The saved bind password only goes to the server and account it was saved for, and only over TLS,
// so a test can't be used to send it somewhere else.
export function bindPasswordForTest(input: { typed: string; url: string; bindDn: string; configuredUrl: string; configuredBindDn: string; saved: string }): { password: string } | { error: string } {
  if (input.typed) return { password: input.typed };
  if (!input.saved) return { password: "" };
  if (input.url !== input.configuredUrl || input.bindDn !== input.configuredBindDn) return { error: "Type the service account password to test a different server or account." };
  if (!/^ldaps:\/\//i.test(input.url)) return { error: "Type the password to test over plain ldap://. The saved one is only sent over ldaps://." };
  return { password: input.saved };
}
