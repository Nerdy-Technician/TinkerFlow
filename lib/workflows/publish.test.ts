import { describe, expect, it } from "vitest";
import { draftChanges, hasChanges, publishableStep } from "./publish";

const step = (stepKey: string, config: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({ id: `id-${stepKey}`, workflowId: "w", stepKey, kind: "set", config, posX: 0, posY: 0, position: 0, ...extra });
const edge = (fromKey: string, toKey: string) => ({ id: "e", workflowId: "w", fromKey, toKey, onStatus: "success", port: "", condition: null });

describe("draftChanges", () => {
  it("ignores moved steps and new row ids", () => {
    const published = { steps: [step("a")], edges: [edge("trigger", "a")] };
    const draft = { steps: [step("a", {}, { id: "other", posX: 300, posY: 90, position: 4 })], edges: [{ ...edge("trigger", "a"), id: "x" }] };
    expect(hasChanges(draftChanges(published, draft))).toBe(false);
  });

  it("reports added, removed and changed steps and changed links", () => {
    const published = { steps: [step("a", { values: { x: 1 } }), step("gone")], edges: [edge("trigger", "a")] };
    const draft = { steps: [step("a", { values: { x: 2 } }), step("new")], edges: [edge("trigger", "a"), edge("a", "new")] };
    expect(draftChanges(published, draft)).toEqual({ added: ["new"], removed: ["gone"], changed: ["a"], links: 1 });
  });

  it("treats key order inside config as the same", () => {
    expect(draftChanges({ steps: [step("a", { x: 1, y: 2 })], edges: [] }, { steps: [step("a", { y: 2, x: 1 })], edges: [] }).changed).toEqual([]);
  });

  it("strips layout from what gets published", () => {
    expect(publishableStep(step("a"))).toEqual({ stepKey: "a", kind: "set", config: {} });
  });
});
