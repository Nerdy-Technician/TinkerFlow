import { describe, expect, it } from "vitest";
import { checkToken } from "./guard";

const now = new Date("2026-12-08T12:00:00Z");
const token = (overrides: Partial<Parameters<typeof checkToken>[0]> = {}) => ({
  scope: "admin",
  expiresAt: null,
  ownerDisabled: false,
  ownerRole: "admin" as const,
  ...overrides,
});

describe("checkToken", () => {
  it("orders read < run < admin", () => {
    expect(checkToken(token({ scope: "read" }), "read", now)).toBeNull();
    expect(checkToken(token({ scope: "read" }), "run", now)).toBe("This token can only read.");
    expect(checkToken(token({ scope: "run" }), "run", now)).toBeNull();
    expect(checkToken(token({ scope: "run" }), "admin", now)).toBe("This token can read and start runs, not change workflows.");
    expect(checkToken(token({ scope: "admin" }), "admin", now)).toBeNull();
  });

  it("refuses expired tokens", () => {
    expect(checkToken(token({ expiresAt: new Date("2026-12-07T00:00:00Z") }), "read", now)).toBe("This token expired.");
    expect(checkToken(token({ expiresAt: new Date("2026-12-09T00:00:00Z") }), "read", now)).toBeNull();
  });

  it("refuses tokens of disabled users", () => {
    expect(checkToken(token({ ownerDisabled: true }), "read", now)).toBe("This token's user is disabled.");
  });

  it("needs an editor to change workflows", () => {
    expect(checkToken(token({ ownerRole: "viewer" }), "admin", now)).toBe("This token's user can't edit workflows.");
    expect(checkToken(token({ ownerRole: "editor" }), "admin", now)).toBeNull();
  });

  it("needs an operator to start runs", () => {
    expect(checkToken(token({ ownerRole: "viewer" }), "run", now)).toBe("This token's user can't start runs.");
  });

  it("treats a service token (no owner) as admin", () => {
    expect(checkToken(token({ ownerRole: null }), "admin", now)).toBeNull();
  });
});
