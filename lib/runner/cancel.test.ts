import { describe, expect, it } from "vitest";
import { executeRun, type RunStep } from "./execute";

const set = (key: string): RunStep => ({ key, kind: "set", method: "", path: "", inputTemplate: {}, config: { values: { key } }, integration: null });

describe("cancelling a run", () => {
  it("stops a straight run before the next step", async () => {
    let checks = 0;
    const result = await executeRun({ trigger: { body: {} }, fetch, steps: [set("a"), set("b"), set("c")], cancelled: () => ++checks > 1 });
    expect(result.status).toBe("cancelled");
    expect(result.steps.map((step) => step.key)).toEqual(["a"]);
  });

  it("stops a graph run before the next step", async () => {
    let checks = 0;
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [set("a"), set("b")],
      edges: [
        { from: "trigger", to: "a", on: "always" },
        { from: "a", to: "b", on: "success" },
      ],
      cancelled: async () => ++checks > 1,
    });
    expect(result.status).toBe("cancelled");
    expect(result.steps.map((step) => step.key)).toEqual(["a"]);
  });

  it("stops between loop items", async () => {
    let checks = 0;
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [{ ...set("loop"), kind: "loop", config: { items: [1, 2, 3] } }, set("touch")],
      edges: [
        { from: "trigger", to: "loop", on: "always" },
        { from: "loop", to: "touch", on: "success", port: "each" },
      ],
      // The graph checks once before the loop, then once per item: stop before the second item.
      cancelled: () => ++checks > 2,
    });
    expect(result.status).toBe("cancelled");
    expect(result.steps.filter((step) => step.key === "touch")).toHaveLength(1);
  });

  it("runs to the end when nobody cancels", async () => {
    const result = await executeRun({ trigger: { body: {} }, fetch, steps: [set("a"), set("b")], cancelled: () => false });
    expect(result.status).toBe("succeeded");
  });
});
