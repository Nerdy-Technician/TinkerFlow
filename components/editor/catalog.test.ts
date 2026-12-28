import { describe, expect, it } from "vitest";
import { stepKinds } from "@/lib/workflows/types";
import { paletteGroups } from "./catalog";

describe("paletteGroups", () => {
  it("lists every built-in step exactly once", () => {
    const listed = paletteGroups.flatMap((group) => group.kinds);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(stepKinds.filter((kind) => kind !== "action").sort());
  });

  it("keeps the order AI, Data, Flow, Core, Human review", () => {
    expect(paletteGroups.map((group) => group.label)).toEqual(["AI", "Data", "Flow", "Core", "Human review"]);
  });
});
