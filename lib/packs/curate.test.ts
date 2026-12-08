import { describe, expect, it } from "vitest";
import { curateOperations, mergeCuration, unknownActions } from "./curate";

describe("curateOperations", () => {
  it("adds labels, descriptions and featured flags from the pack", () => {
    const out = curateOperations([{ operationId: "a" }, { operationId: "b" }], { a: { label: "Send", description: "Sends it", featured: true } });
    expect(out).toEqual([
      { operationId: "a", label: "Send", description: "Sends it", featured: true },
      { operationId: "b", label: "", description: "", featured: false },
    ]);
  });

  it("works without a pack", () => {
    expect(curateOperations([{ operationId: "a" }])).toEqual([{ operationId: "a", label: "", description: "", featured: false }]);
  });
});

describe("unknownActions", () => {
  it("names curated ids the spec doesn't have", () => {
    expect(unknownActions({ a: { label: "A" }, gone: { label: "G" } }, ["a", "b"])).toEqual(["gone"]);
  });
});

describe("mergeCuration", () => {
  const kept = { label: "Mine", description: "From AI", featured: false };
  it("keeps labels people or AI set when the pack has none", () => {
    expect(mergeCuration(kept, undefined)).toEqual(kept);
  });

  it("lets the pack win when it defines the action", () => {
    expect(mergeCuration(kept, { label: "Pack", featured: true })).toEqual({ label: "Pack", description: "From AI", featured: true });
  });
});
