import { describe, expect, it } from "vitest";
import { branchNodes, orderNodes, pythonProgram, pythonSandbox, runJavaScript, runPython, transformStep } from "./builtin";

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

describe("python sandbox", () => {
  it("is off without a uid", () => {
    expect(pythonSandbox({})).toBeNull();
    expect(pythonSandbox({ PYTHON_SANDBOX_UID: "abc" })).toBeNull();
  });

  it("uses the uid as the gid by default", () => {
    expect(pythonSandbox({ PYTHON_SANDBOX_UID: "65534" })).toEqual({ uid: 65534, gid: 65534 });
  });

  it("takes a separate gid", () => {
    expect(pythonSandbox({ PYTHON_SANDBOX_UID: "1001", PYTHON_SANDBOX_GID: "100" })).toEqual({ uid: 1001, gid: 100 });
  });

  it("refuses to run without a sandbox", async () => {
    await expect(runPython("result=1", {}, null, {})).rejects.toThrow(
      "Python steps are off. Set PYTHON_SANDBOX_UID on the worker to run them as an unprivileged user.",
    );
  });
});

describe("python program", () => {
  it("caps memory, CPU and processes before the step's code runs", () => {
    const program = pythonProgram("result = 1");
    const limits = program.indexOf("resource.setrlimit(resource.RLIMIT_AS");
    expect(limits).toBeGreaterThan(-1);
    expect(program).toContain("resource.RLIMIT_CPU");
    expect(program).toContain("resource.RLIMIT_NPROC");
    expect(program.indexOf("result = 1")).toBeGreaterThan(limits);
  });
});
