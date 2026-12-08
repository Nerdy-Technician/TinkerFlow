import { describe, expect, it } from "vitest";
import { checkLdap, checkOidc } from "./connection-test";
import type { LdapConnection } from "./ldap";

const settings = { url: "ldaps://dc.lan", bindDn: "cn=svc,dc=lan", bindPassword: "pw", searchBase: "dc=lan", userFilter: "(uid={{username}})", emailAttribute: "mail", nameAttribute: "cn", rejectUnauthorized: true };

function fake(overrides: Partial<LdapConnection> = {}): LdapConnection {
  return { bind: async () => {}, search: async () => [{ dn: "dc=lan" }], unbind: async () => {}, ...overrides };
}

describe("checkLdap", () => {
  it("binds and reads the search base", async () => {
    expect(await checkLdap(settings, () => fake())).toEqual({ ok: true, detail: "Connected as cn=svc,dc=lan and read dc=lan." });
  });

  it("says when the bind is refused", async () => {
    const result = await checkLdap(settings, () => fake({ bind: async () => { throw new Error("Invalid Credentials"); } }));
    expect(result).toEqual({ ok: false, detail: "The server refused the bind DN or password: Invalid Credentials" });
  });

  it("says when the search base can't be read", async () => {
    const result = await checkLdap(settings, () => fake({ search: async () => { throw new Error("No Such Object"); } }));
    expect(result).toEqual({ ok: false, detail: "Connected, but couldn't read dc=lan: No Such Object" });
  });

  it("needs a URL and a search base", async () => {
    expect(await checkLdap({ ...settings, url: "" }, () => fake())).toEqual({ ok: false, detail: "Enter the server URL and search base." });
  });
});

describe("checkOidc", () => {
  const discovery = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

  it("reads the discovery document", async () => {
    const result = await checkOidc("https://auth.lan/application/o/tf/", discovery({ issuer: "https://auth.lan/application/o/tf/", authorization_endpoint: "https://auth.lan/authorize" }));
    expect(result).toEqual({ ok: true, detail: "Found the identity provider at https://auth.lan/application/o/tf/." });
  });

  it("catches an issuer mismatch", async () => {
    const result = await checkOidc("https://auth.lan/", discovery({ issuer: "https://other.lan/", authorization_endpoint: "x" }));
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("https://other.lan/");
  });

  it("reports HTTP errors", async () => {
    expect(await checkOidc("https://auth.lan", discovery({}, 404))).toEqual({ ok: false, detail: "https://auth.lan/.well-known/openid-configuration answered HTTP 404. Check the issuer URL." });
  });
});
