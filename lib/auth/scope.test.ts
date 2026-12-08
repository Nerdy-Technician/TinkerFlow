import { describe, expect, it } from "vitest";
import { decideScope, scopeAllows } from "./scope";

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
