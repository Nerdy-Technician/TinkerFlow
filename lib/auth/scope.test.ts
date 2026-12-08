import { describe, expect, it } from "vitest";
import { decideScope, scopeAllows, tokenScope, workflowVisible } from "./scope";

describe("scopeAllows", () => {
  it("lets an unscoped user see anything", () => {
    expect(scopeAllows({ all: true }, "b")).toBe(true);
    expect(scopeAllows({ all: true }, null)).toBe(true);
  });

  it("limits a scoped user to their tenants and untenanted rows", () => {
    const scope = { all: false as const, tenantIds: ["a"] };
    expect(scopeAllows(scope, "a")).toBe(true);
    expect(scopeAllows(scope, null)).toBe(true);
    expect(scopeAllows(scope, "b")).toBe(false);
  });

  it("allows only untenanted rows with no tenants", () => {
    expect(scopeAllows({ all: false, tenantIds: [] }, "a")).toBe(false);
    expect(scopeAllows({ all: false, tenantIds: [] }, null)).toBe(true);
  });
});

describe("decideScope", () => {
  it("gives admins everything even with memberships", () => {
    expect(decideScope("admin", ["a"])).toEqual({ all: true });
  });

  it("gives users in no tenant everything", () => {
    expect(decideScope("editor", [])).toEqual({ all: true });
  });

  it("scopes members to their tenants", () => {
    expect(decideScope("operator", ["a", "b"])).toEqual({ all: false, tenantIds: ["a", "b"] });
  });
});

describe("strict scope (tenant-bound tokens)", () => {
  it("hides rows with no tenant", () => {
    const scope = { all: false as const, tenantIds: ["a"], strict: true };
    expect(scopeAllows(scope, "a")).toBe(true);
    expect(scopeAllows(scope, null)).toBe(false);
    expect(scopeAllows(scope, "b")).toBe(false);
  });
});

describe("tokenScope", () => {
  it("binds to the token's tenant while the owner can still see it", () => {
    expect(tokenScope("a", { all: true })).toEqual({ all: false, tenantIds: ["a"], strict: true });
    expect(tokenScope("a", { all: false, tenantIds: ["a", "b"] })).toEqual({ all: false, tenantIds: ["a"], strict: true });
  });

  it("refuses when the owner lost the tenant", () => {
    expect(tokenScope("a", { all: false, tenantIds: ["b"] })).toBeNull();
  });

  it("uses the owner's scope for a token with no tenant", () => {
    expect(tokenScope(null, { all: false, tenantIds: ["b"] })).toEqual({ all: false, tenantIds: ["b"] });
  });
});

describe("workflowVisible", () => {
  const strict = { all: false as const, tenantIds: ["a"], strict: true };
  it("shows per-tenant workflows to a tenant token", () => {
    expect(workflowVisible(strict, { tenantMode: "each", tenantId: null })).toBe(true);
    expect(workflowVisible(strict, { tenantMode: "one", tenantId: "a" })).toBe(true);
  });

  it("hides the MSP's own workflows and other tenants' from a tenant token", () => {
    expect(workflowVisible(strict, { tenantMode: "none", tenantId: null })).toBe(false);
    expect(workflowVisible(strict, { tenantMode: "one", tenantId: "b" })).toBe(false);
  });
});
