import { describe, expect, it } from "vitest";
import { asRole, checkUserChange, hasRole } from "./roles";

const admin = { id: "a", role: "admin" as const, disabled: false };

describe("hasRole", () => {
  it("orders viewer < operator < editor < admin", () => {
    expect(hasRole("editor", "operator")).toBe(true);
    expect(hasRole("operator", "editor")).toBe(false);
    expect(hasRole("admin", "admin")).toBe(true);
    expect(hasRole("viewer", "operator")).toBe(false);
  });

  it("treats unknown roles as viewer", () => {
    expect(asRole("root")).toBe("viewer");
  });
});

describe("checkUserChange", () => {
  it("blocks removing the last active admin", () => {
    expect(checkUserChange({ actorId: "b", target: admin, activeAdmins: 1, change: { kind: "disable" } })).toMatch(/at least one active admin/);
    expect(checkUserChange({ actorId: "b", target: admin, activeAdmins: 1, change: { kind: "role", role: "editor" } })).toMatch(/at least one/);
    expect(checkUserChange({ actorId: "b", target: admin, activeAdmins: 1, change: { kind: "delete" } })).toMatch(/at least one/);
  });

  it("allows demoting an admin when another is active", () => {
    expect(checkUserChange({ actorId: "b", target: admin, activeAdmins: 2, change: { kind: "role", role: "editor" } })).toBeNull();
  });

  it("stops admins from locking themselves out", () => {
    expect(checkUserChange({ actorId: "a", target: admin, activeAdmins: 3, change: { kind: "disable" } })).toMatch(/own account/);
    expect(checkUserChange({ actorId: "a", target: admin, activeAdmins: 3, change: { kind: "delete" } })).toMatch(/own account/);
    expect(checkUserChange({ actorId: "a", target: admin, activeAdmins: 3, change: { kind: "role", role: "viewer" } })).toMatch(/own admin role/);
  });

  it("lets an admin reset their own password", () => {
    expect(checkUserChange({ actorId: "a", target: admin, activeAdmins: 1, change: { kind: "password" } })).toBeNull();
  });
});
