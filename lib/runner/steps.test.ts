import { describe, expect, it } from "vitest";
import { executeRun, type RunStep } from "./execute";

const blank = (key: string, kind: string, config: Record<string, unknown>): RunStep => ({
  key,
  kind,
  method: "",
  path: "",
  inputTemplate: {},
  config,
  integration: null,
});

describe("retries and webhook response", () => {
  it("continues after an error when the step says so", async () => {
    let calls = 0;
    const result = await executeRun({
      trigger: { body: {} },
      fetch: async () => {
        calls += 1;
        return new Response("no", { status: 500 });
      },
      steps: [{ key: "stop", kind: "http", method: "", path: "", inputTemplate: {}, config: { method: "GET", url: "https://example.com/no" }, continueOnError: true, integration: null }],
    });
    expect(calls).toBe(1);
    expect(result.status).toBe("succeeded");
  });

  it("captures a respond step", async () => {
    let captured: unknown;
    const result = await executeRun({
      trigger: { body: { ok: true } },
      fetch,
      onResponse: (response) => {
        captured = response;
      },
      steps: [blank("answer", "respond", { status: 201, body: { ok: "{{trigger.body.ok}}" } })],
    });
    expect(result.status).toBe("succeeded");
    expect(captured).toEqual({ status: 201, body: { ok: true } });
  });
});

describe("loop and switch", () => {
  it("runs the each branch once per item and keeps the results", async () => {
    const steps = [blank("loop", "loop", { items: [{ id: "a" }, { id: "b" }] }), blank("touch", "set", { values: { id: "{{item.id}}" } })];
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps,
      edges: [
        { from: "trigger", to: "loop", on: "always" },
        { from: "loop", to: "touch", on: "success", port: "each" },
      ],
    });
    expect(result.status).toBe("succeeded");
    expect(result.steps.find((step) => step.key === "loop")?.json).toEqual([{ id: "a" }, { id: "b" }]);
  });

  it("follows only the matching switch port", async () => {
    const steps = [blank("route", "switch", { value: "closed", cases: ["open", "closed"] }), blank("open", "set", { values: { which: "open" } }), blank("closed", "set", { values: { which: "closed" } })];
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps,
      edges: [
        { from: "trigger", to: "route", on: "always" },
        { from: "route", to: "open", on: "success", port: "open" },
        { from: "route", to: "closed", on: "success", port: "closed" },
      ],
    });
    expect(result.steps.map((step) => step.key)).toEqual(["route", "closed"]);
  });
});
