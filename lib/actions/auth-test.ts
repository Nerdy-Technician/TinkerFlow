"use server";

import { requireRole } from "../auth/session";
import { bindPasswordForTest, checkLdap, checkOidc, type ConnectionCheck } from "../auth/connection-test";
import { ldaptsConnection } from "../auth/ldap-client";
import { openSecret } from "../credentials/store";
import { getSettings } from "../settings/store";
import { guardedFetchText } from "../store/fetch";

export type CheckState = ConnectionCheck | null;

// Tests what's in the form, using the saved secret when the password box is left blank.
export async function testLdapConnection(_previous: CheckState, formData: FormData): Promise<CheckState> {
  await requireRole("admin");
  const saved = await getSettings();
  const url = String(formData.get("ldapUrl") ?? "").trim();
  const bindDn = String(formData.get("ldapBindDn") ?? "").trim();
  const secret = bindPasswordForTest({
    typed: String(formData.get("ldapBindPassword") ?? ""),
    url,
    bindDn,
    configuredUrl: process.env.LDAP_URL || saved.ldapUrl,
    configuredBindDn: process.env.LDAP_BIND_DN || saved.ldapBindDn,
    saved: saved.ldapBindPasswordCiphertext ? (openSecret(saved.ldapBindPasswordCiphertext).secret ?? "") : (process.env.LDAP_BIND_PASSWORD ?? ""),
  });
  if ("error" in secret) return { ok: false, detail: secret.error };
  const settings = {
    url,
    bindDn,
    bindPassword: secret.password,
    searchBase: String(formData.get("ldapSearchBase") ?? "").trim(),
    userFilter: String(formData.get("ldapUserFilter") ?? "").trim(),
    emailAttribute: "mail",
    nameAttribute: "displayName",
    rejectUnauthorized: process.env.LDAP_TLS_REJECT_UNAUTHORIZED !== "false",
  };
  if (!/^ldaps?:\/\//i.test(settings.url)) return { ok: false, detail: "The server URL starts with ldap:// or ldaps://." };
  return checkLdap(settings, () => ldaptsConnection(settings));
}

export async function testOidcConnection(_previous: CheckState, formData: FormData): Promise<CheckState> {
  await requireRole("admin");
  const issuer = String(formData.get("oidcIssuer") ?? "").trim();
  if (!/^https?:\/\//i.test(issuer)) return { ok: false, detail: "The issuer starts with https://." };
  // Identity providers are often on the LAN, so private addresses are allowed; metadata and link-local stay blocked.
  const fetchText = (async (input: string | URL | Request) => {
    const fetched = await guardedFetchText(String(input), { allowPrivateNetwork: true, timeoutMs: 8000, maxBytes: 512 * 1024 });
    return new Response(fetched.text, { status: fetched.status });
  }) as typeof fetch;
  return checkOidc(issuer, fetchText);
}
