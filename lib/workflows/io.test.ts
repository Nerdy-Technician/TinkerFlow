import { describe, expect, it } from "vitest";
import { applyInputs, parseInputs, parseOutputs, type WorkflowInput } from "./io";

const field = (patch: Partial<WorkflowInput>): WorkflowInput => ({ name: "x", label: "", type: "text", required: false, default: "", ...patch });

describe("workflow inputs", () => {
  it("keeps only valid, unique names", () => {
    expect(parseInputs([{ name: "ok" }, { name: "ok" }, { name: "bad name" }, { name: "9no" }, "junk"]).map((item) => item.name)).toEqual(["ok"]);
    expect(parseOutputs([{ name: "result", value: "{{steps.a.json}}" }, { name: "" }])).toEqual([{ name: "result", value: "{{steps.a.json}}" }]);
  });

  it("converts types and fills defaults", () => {
    const fields = [field({ name: "count", type: "number" }), field({ name: "force", type: "boolean", default: "false" }), field({ name: "tags", type: "json" })];
    expect(applyInputs(fields, { count: "3", tags: '["a"]', extra: 1 })).toEqual({ ok: true, value: { count: 3, force: false, tags: ["a"], extra: 1 } });
  });

  it("reports missing and malformed inputs together", () => {
    const fields = [field({ name: "email", label: "Email", required: true }), field({ name: "count", type: "number" })];
    expect(applyInputs(fields, { count: "lots" })).toEqual({ ok: false, error: "Email is required; count must be a number." });
  });

  it("passes input through when nothing is declared", () => {
    expect(applyInputs([], { a: 1 })).toEqual({ ok: true, value: { a: 1 } });
  });
});
