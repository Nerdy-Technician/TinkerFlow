import { describe, expect, it } from "vitest";
import { collectFormBody } from "./answers";
import { decideFormAccess, formLinkNote, safeFormNext } from "./access";
import { fieldProblem } from "./parse";
import { formResultMessage } from "./present";
import type { FormField } from "../workflows/types";

const text = (patch: Partial<FormField> = {}): FormField => ({ key: "name", label: "Name", type: "text", required: false, ...patch });

describe("form access", () => {
  it("keeps a public form open", () => {
    expect(decideFormAccess("public", { signedIn: false, admin: false, tenantChosen: false, member: false })).toBe("allow");
  });

  it("sends a signed-in form to login", () => {
    expect(decideFormAccess("signed_in", { signedIn: false, admin: false, tenantChosen: false, member: false })).toBe("signin");
    expect(decideFormAccess("signed_in", { signedIn: true, admin: false, tenantChosen: false, member: false })).toBe("allow");
  });

  it("limits a tenant form to members and admins", () => {
    const base = { signedIn: true, admin: false, tenantChosen: true, member: false };
    expect(decideFormAccess("tenant", base)).toBe("deny");
    expect(decideFormAccess("tenant", { ...base, member: true })).toBe("allow");
    expect(decideFormAccess("tenant", { ...base, admin: true })).toBe("allow");
    expect(decideFormAccess("tenant", { ...base, tenantChosen: false })).toBe("closed");
  });

  it("only returns to a form path", () => {
    expect(safeFormNext("/f/abc?client=ada")).toBe("/f/abc?client=ada");
    expect(safeFormNext("/p/abc")).toBe("/p/abc");
    expect(safeFormNext("/a/tok")).toBe("/a/tok");
    expect(safeFormNext("/a/../settings")).toBe("/dashboard");
    expect(safeFormNext("https://evil.example/f/abc")).toBe("/dashboard");
    expect(safeFormNext("/workflows")).toBe("/dashboard");
  });

  it("warns when the public link is local", () => {
    expect(formLinkNote("http://localhost:3000/f/abc")).toMatch(/this machine/);
    expect(formLinkNote("https://flow.example.com/f/abc")).toBeNull();
  });
});

describe("form validation", () => {
  it("enforces length, pattern, and number range", () => {
    expect(fieldProblem(text({ required: true }), "  ")).toMatch(/required/);
    expect(fieldProblem(text({ validate: { minLength: 3, maxLength: 5 } }), "ab")).toMatch(/at least 3/);
    expect(fieldProblem(text({ validate: { pattern: "^[A-Z]+$" } }), "ab")).toMatch(/format/);
    expect(fieldProblem(text({ validate: { pattern: "^[A-Z]+$" } }), "AB")).toBeNull();
    expect(fieldProblem(text({ type: "number", validate: { min: 1, max: 3 } }), "4")).toMatch(/at most 3/);
  });
});

describe("form answers", () => {
  it("keeps a hidden tenant value and rejects a person outside the list", async () => {
    const fields: FormField[] = [
      { key: "customer", label: "Customer", type: "hidden", required: false, prefill: "tenant" },
      { key: "owner", label: "Owner", type: "user", required: true },
    ];
    const denied = new FormData();
    denied.set("owner", "stranger@example.com");
    expect((await collectFormBody(fields, denied, { tenantName: "Northwind", users: ["ada@example.com"], tenants: [] })).error).toMatch(/not in the list/);

    const posted = new FormData();
    posted.set("owner", "ada@example.com");
    posted.set("customer", "spoofed");
    const collected = await collectFormBody(fields, posted, { tenantName: "Northwind", users: ["ada@example.com"], tenants: [] });
    expect(collected.error).toBeNull();
    expect(collected.body).toEqual({ customer: "Northwind", owner: "ada@example.com" });
  });

  it("skips a required field that is hidden by its condition", async () => {
    const fields: FormField[] = [
      { key: "kind", label: "Kind", type: "text", required: false },
      { key: "detail", label: "Detail", type: "text", required: true, showWhen: { field: "kind", equals: "other" } },
    ];
    const posted = new FormData();
    posted.set("kind", "bug");
    const collected = await collectFormBody(fields, posted, { tenantName: "", users: [], tenants: [] });
    expect(collected.error).toBeNull();
    expect(collected.body).toEqual({ kind: "bug" });
  });
});

describe("form result", () => {
  it("shows a respond message once the run finishes", () => {
    expect(formResultMessage("queued", null).pending).toBe(true);
    expect(formResultMessage("succeeded", JSON.stringify({ message: "Ticket #1234 created" })).message).toBe("Ticket #1234 created");
    expect(formResultMessage("succeeded", null).message).toBe("Finished.");
    expect(formResultMessage("failed", null).message).toBe("The workflow did not finish.");
  });
});

describe("richer form fields", () => {
  const base = { key: "x", label: "X", type: "text" as const, required: false };

  it("checks the new field types", async () => {
    const { fieldProblem } = await import("./parse");
    expect(fieldProblem({ ...base, type: "url" }, "example.com")).toMatch(/web address/);
    expect(fieldProblem({ ...base, type: "url" }, "https://example.com/a")).toBeNull();
    expect(fieldProblem({ ...base, type: "tel" }, "+44 20 7946 0958")).toBeNull();
    expect(fieldProblem({ ...base, type: "tel" }, "call me")).toMatch(/phone/);
    expect(fieldProblem({ ...base, type: "time" }, "25:00")).toMatch(/time/);
    expect(fieldProblem({ ...base, type: "datetime" }, "2026-12-21T09:30")).toBeNull();
    expect(fieldProblem({ ...base, type: "rating" }, "6")).toMatch(/1 to 5/);
  });

  it("shows fields on richer conditions", async () => {
    const { fieldVisible } = await import("./parse");
    const when = (op: string, equals = "") => ({ ...base, showWhen: { field: "kind", equals, op: op as never } });
    expect(fieldVisible(when("not_equals", "a"), { kind: "b" })).toBe(true);
    expect(fieldVisible(when("one_of", "a, b"), { kind: "b" })).toBe(true);
    expect(fieldVisible(when("one_of", "a, b"), { kind: "c" })).toBe(false);
    expect(fieldVisible(when("contains", "vpn"), { kind: "email,vpn" })).toBe(true);
    expect(fieldVisible(when("empty"), { kind: "" })).toBe(true);
    expect(fieldVisible(when("not_empty"), { kind: "" })).toBe(false);
    expect(fieldVisible({ ...base, showWhen: { field: "kind", equals: "a" } }, { kind: "a" })).toBe(true);
  });

  it("reads choices from what an options workflow returned", async () => {
    const { choicesFromResult } = await import("./parse");
    expect(choicesFromResult(["a", "b"])).toEqual([{ label: "a", value: "a" }, { label: "b", value: "b" }]);
    expect(choicesFromResult({ options: [{ id: 1, name: "Acme" }] })).toEqual([{ label: "Acme", value: "1" }]);
    expect(choicesFromResult({ sites: [{ code: "LDN", title: "London" }] }, "title", "code")).toEqual([{ label: "London", value: "LDN" }]);
    expect(choicesFromResult({ nothing: 1 })).toEqual([]);
  });
});

describe("options workflow results keyed by step", () => {
  it("finds the list inside a step's result", async () => {
    const { choicesFromResult } = await import("./parse");
    expect(choicesFromResult({ sites: { options: [{ id: "LDN", name: "London" }] } })).toEqual([{ label: "London", value: "LDN" }]);
  });
});
