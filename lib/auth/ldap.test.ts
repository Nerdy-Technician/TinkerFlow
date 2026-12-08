import { describe, expect, it } from "vitest";
import { authenticateLdap, buildUserFilter, escapeFilterValue, ldapSettings, type LdapConnection, type LdapEntry } from "./ldap";

const settings = ldapSettings({
  LDAP_URL: "ldaps://dir.example.com",
  LDAP_SEARCH_BASE: "ou=people,dc=example,dc=com",
  LDAP_BIND_DN: "cn=svc,dc=example,dc=com",
  LDAP_BIND_PASSWORD: "svc-pass",
})!;

function directory(entries: LdapEntry[], passwords: Record<string, string>) {
  const calls: string[] = [];
  const connect = (): LdapConnection => ({
    bind: async (dn, password) => {
      calls.push(`bind ${dn}`);
      if (passwords[dn] !== password) throw new Error("invalid credentials");
    },
    search: async (_base, filter) => {
      calls.push(`search ${filter}`);
      return entries;
    },
    unbind: async () => undefined,
  });
  return { connect, calls };
}

describe("ldap filters", () => {
  it("escapes filter metacharacters", () => {
    expect(escapeFilterValue("a*b(c)\\")).toBe("a\\2ab\\28c\\29\\5c");
    expect(buildUserFilter("(uid={{username}})", "*")).toBe("(uid=\\2a)");
  });

  it("is off unless url and search base are set", () => {
    expect(ldapSettings({})).toBeNull();
    expect(settings.userFilter).toContain("sAMAccountName");
  });
});

describe("authenticateLdap", () => {
  const ada = { dn: "uid=ada,ou=people,dc=example,dc=com", mail: ["Ada@Example.com"], displayName: "Ada" };
  const passwords = { "cn=svc,dc=example,dc=com": "svc-pass", [ada.dn]: "bench-lamp" };

  it("binds as the service, finds the user, then binds as the user", async () => {
    const { connect, calls } = directory([ada], passwords);
    await expect(authenticateLdap({ username: "ada", password: "bench-lamp" }, settings, connect)).resolves.toEqual({
      email: "ada@example.com",
      name: "Ada",
    });
    expect(calls).toEqual([
      "bind cn=svc,dc=example,dc=com",
      "search (|(mail=ada)(uid=ada)(sAMAccountName=ada))",
      `bind ${ada.dn}`,
    ]);
  });

  it("rejects wrong passwords, empty passwords, and ambiguous matches", async () => {
    const { connect } = directory([ada], passwords);
    await expect(authenticateLdap({ username: "ada", password: "nope" }, settings, connect)).resolves.toBeNull();
    await expect(authenticateLdap({ username: "ada", password: "" }, settings, connect)).resolves.toBeNull();
    const twice = directory([ada, { ...ada, dn: "uid=ada2" }], passwords);
    await expect(authenticateLdap({ username: "ada", password: "bench-lamp" }, settings, twice.connect)).resolves.toBeNull();
  });
});
