import { describe, expect, it } from "vitest";
import { executeRun, loopSettings, type RunEdge, type RunStep } from "./execute";

const step = (key: string, kind: string, config: Record<string, unknown> = {}): RunStep => ({ key, kind, method: "", path: "", inputTemplate: {}, config, integration: null });
const set = (key: string) => step(key, "set", { values: { from: key } });
const order = (result: Awaited<ReturnType<typeof executeRun>>) => result.steps.map((entry) => entry.key);

describe("join", () => {
  // trigger → a → slow → join, trigger → b → join. Without a join, "after" would run once a branch arrived.
  const edges: RunEdge[] = [
    { from: "trigger", to: "a", on: "always" },
    { from: "trigger", to: "b", on: "always" },
    { from: "a", to: "slow", on: "success" },
    { from: "slow", to: "join", on: "success" },
    { from: "b", to: "join", on: "success" },
    { from: "join", to: "after", on: "success" },
  ];

  it("waits for every branch and keys its output by branch", async () => {
    const result = await executeRun({ trigger: { body: {} }, fetch, steps: [set("a"), set("b"), set("slow"), step("join", "join"), set("after")], edges });
    expect(result.status).toBe("succeeded");
    expect(order(result)).toEqual(["a", "b", "slow", "join", "after"]);
    expect(result.steps.find((entry) => entry.key === "join")?.json).toEqual({ slow: { from: "slow" }, b: { from: "b" } });
  });

  it("goes ahead on the first branch in any mode", async () => {
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [set("a"), set("b"), set("slow"), set("slower"), step("join", "join", { mode: "any" })],
      edges: [
        { from: "trigger", to: "a", on: "always" },
        { from: "trigger", to: "b", on: "always" },
        { from: "a", to: "slow", on: "success" },
        { from: "slow", to: "slower", on: "success" },
        { from: "slower", to: "join", on: "success" },
        { from: "b", to: "join", on: "success" },
      ],
    });
    expect(order(result)).toEqual(["a", "b", "slow", "join", "slower"]);
    expect(result.steps.find((entry) => entry.key === "join")?.json).toEqual({ b: { from: "b" } });
  });

  it("does not wait forever for a branch that was skipped", async () => {
    const result = await executeRun({
      trigger: { body: { status: "open" } },
      fetch,
      steps: [step("route", "switch", { value: "{{trigger.body.status}}", cases: ["open", "closed"] }), set("opened"), set("closed"), step("join", "join")],
      edges: [
        { from: "trigger", to: "route", on: "always" },
        { from: "route", to: "opened", on: "success", port: "open" },
        { from: "route", to: "closed", on: "success", port: "closed" },
        { from: "opened", to: "join", on: "success" },
        { from: "closed", to: "join", on: "success" },
      ],
    });
    expect(result.status).toBe("succeeded");
    expect(order(result)).toEqual(["route", "opened", "join"]);
    expect(result.steps.find((entry) => entry.key === "join")?.json).toEqual({ opened: { from: "opened" } });
  });
});

describe("loop batching and concurrency", () => {
  const edges: RunEdge[] = [
    { from: "trigger", to: "loop", on: "always" },
    { from: "loop", to: "touch", on: "success", port: "each" },
  ];

  it("hands each pass a batch of items", async () => {
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [step("loop", "loop", { items: [1, 2, 3, 4, 5], batchSize: 2 }), step("touch", "set", { values: { size: "{{item.length}}" } })],
      edges,
    });
    expect(result.steps.filter((entry) => entry.key === "touch")).toHaveLength(3);
    expect(result.steps.find((entry) => entry.key === "loop")?.json).toEqual([{ size: 2 }, { size: 2 }, { size: 1 }]);
  });

  it("runs passes side by side without mixing up their items", async () => {
    const started = Date.now();
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [step("loop", "loop", { items: ["a", "b", "c", "d"], concurrency: 4 }), step("pause", "wait", { seconds: 1 }), step("touch", "set", { values: { id: "{{item}}" } })],
      edges: [...edges.slice(0, 1), { from: "loop", to: "pause", on: "success", port: "each" }, { from: "pause", to: "touch", on: "success" }],
    });
    expect(Date.now() - started).toBeLessThan(2500);
    expect(result.steps.find((entry) => entry.key === "loop")?.json).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]);
  });

  it("keeps settings in range", () => {
    expect(loopSettings({})).toEqual({ batchSize: 1, concurrency: 1 });
    expect(loopSettings({ batchSize: "5", concurrency: 99 })).toEqual({ batchSize: 5, concurrency: 10 });
    expect(loopSettings({ batchSize: -3, concurrency: 0 })).toEqual({ batchSize: 1, concurrency: 1 });
  });
});
