import { describe, expect, it } from "vitest";
import { branchNodes, orderNodes, runJavaScript, transformStep } from "./builtin";

describe("transform steps", () => {
  const context = { steps: { list: { json: [{ id: 1, ok: true }, { id: 2, ok: false }] } }, item: undefined };

  it("filters, maps, and merges", () => {
    expect(transformStep("filter", { items: "{{steps.list.json}}", where: { left: "{{item.ok}}", op: "equals", right: "true" } }, context)).toEqual([{ id: 1, ok: true }]);
    expect(transformStep("map", { items: "{{steps.list.json}}", as: { id: "{{item.id}}" } }, context)).toEqual([{ id: 1 }, { id: 2 }]);
    expect(transformStep("merge", { mode: "concat", sources: ["list"] }, { steps: { list: { json: [1] }, extra: { json: [2] } } })).toEqual([1]);
    expect(transformStep("switch", { value: "closed", cases: ["open", "closed"] }, {})).toMatchObject({ matched: "closed" });
  });

  it("keeps the each-branch separate from the done-branch", () => {
    const edges = [
      { from: "loop", to: "touch", port: "each" },
      { from: "touch", to: "note" },
      { from: "loop", to: "after", port: "done" },
    ];
    expect(branchNodes(edges, "loop", "each")).toEqual(["touch", "note"]);
    expect(orderNodes(["note", "touch"], edges)).toEqual(["touch", "note"]);
  });
});

describe("javascript step", () => {
  it("returns a value from input and item", async () => {
    expect(await runJavaScript("return input.n + item", { n: 2 }, 3)).toBe(5);
  });

  it("does not expose the process object", async () => {
    await expect(runJavaScript("return process.env", {}, null)).rejects.toThrow();
  });
});
