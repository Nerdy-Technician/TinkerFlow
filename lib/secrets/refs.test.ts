import { describe, expect, it } from "vitest";
import { containsRef, parseRef, resolveRefs } from "./refs";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("parseRef", () => {
  it("reads a provider, path and field", () => {
    expect(parseRef("vault://secret/app#password")).toEqual({ provider: "vault", path: "secret/app", field: "password" });
    expect(parseRef("infisical://proj/prod/db#DB_PASS")).toEqual({ provider: "infisical", path: "proj/prod/db", field: "DB_PASS" });
    expect(parseRef("bw://1234#password")).toEqual({ provider: "bw", path: "1234", field: "password" });
  });

  it("ignores plain values and references without a field", () => {
    expect(parseRef("plain")).toBeNull();
    expect(parseRef("vault://x")).toBeNull();
    expect(parseRef("ftp://x#y")).toBeNull();
  });
});

describe("resolveRefs", () => {
  it("reads Vault KV v2", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.push(`${url} ${new Headers(init?.headers).get("x-vault-token")}`);
      return json({ data: { data: { password: "pw" } } });
    }) as typeof fetch;
    const out = await resolveRefs({ a: "vault://secret/team/app#password", b: "plain" }, fetchImpl, { VAULT_ADDR: "https://vault.lan", VAULT_TOKEN: "t" });
    expect(out).toEqual({ a: "pw", b: "plain" });
    expect(seen).toEqual(["https://vault.lan/v1/secret/data/team/app t"]);
  });

  it("reads Infisical", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (url: string) => {
      seen.push(url);
      return json({ secret: { secretValue: "v" } });
    }) as typeof fetch;
    const out = await resolveRefs({ a: "infisical://proj/prod/db#DB_PASS" }, fetchImpl, { INFISICAL_TOKEN: "t" });
    expect(out.a).toBe("v");
    expect(seen[0]).toBe("https://app.infisical.com/api/v3/secrets/raw/DB_PASS?workspaceId=proj&environment=prod&secretPath=%2Fdb");
  });

  it("reads Bitwarden login fields and custom fields", async () => {
    const fetchImpl = (async () => json({ success: true, data: { login: { password: "lp" }, fields: [{ name: "api", value: "fv" }] } })) as typeof fetch;
    expect(await resolveRefs({ a: "bw://id#password", b: "bw://id#api" }, fetchImpl, {})).toEqual({ a: "lp", b: "fv" });
  });

  it("fetches each reference once", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return json({ data: { data: { p: "x" } } });
    }) as typeof fetch;
    await resolveRefs({ a: "vault://s/a#p", b: "vault://s/a#p" }, fetchImpl, { VAULT_ADDR: "http://v", VAULT_TOKEN: "t" });
    expect(calls).toBe(1);
  });

  it("says what is missing", async () => {
    await expect(resolveRefs({ a: "vault://secret/app#password" }, fetch, {})).rejects.toThrow(
      "vault://secret/app#password needs VAULT_ADDR and VAULT_TOKEN on the worker.",
    );
  });

  it("names the reference but never the token on failure", async () => {
    const fetchImpl = (async () => json({}, 404)) as typeof fetch;
    const failure = resolveRefs({ a: "vault://secret/app#password" }, fetchImpl, { VAULT_ADDR: "http://v", VAULT_TOKEN: "tok-secret" });
    await expect(failure).rejects.toThrow(/vault:\/\/secret\/app#password/);
    await expect(failure).rejects.not.toThrow(/tok-secret/);
  });
});

describe("reference safety", () => {
  it("refuses dot segments and odd characters", () => {
    expect(parseRef("vault://secret/../sys/raw#x")).toBeNull();
    expect(parseRef("vault://secret/./app#x")).toBeNull();
    expect(parseRef("vault://secret//app#x")).toBeNull();
    expect(parseRef("vault://secret/a?b#x")).toBeNull();
  });

  it("spots references among values", () => {
    expect(containsRef({ a: "plain", b: "vault://secret/app#password" })).toBe(true);
    expect(containsRef({ a: "plain" })).toBe(false);
  });
});
