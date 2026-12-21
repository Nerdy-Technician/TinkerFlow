import { describe, expect, it } from "vitest";
import { compareOutputs, pinsFor, testPassed } from "./compare";

describe("workflow tests", () => {
  it("pins only steps that reach outside, and lists ones with nothing recorded", () => {
    const steps = [
      { key: "get", kind: "action" },
      { key: "shape", kind: "set" },
      { key: "post", kind: "http" },
    ];
    expect(pinsFor(steps, { get: { id: 1 }, shape: { x: 1 } })).toEqual({ pins: { get: { id: 1 } }, unrecorded: ["post"] });
  });

  it("finds changed, missing and new outputs, ignoring key order", () => {
    const differences = compareOutputs({ a: { x: 1, y: 2 }, b: 1, gone: true }, { a: { y: 2, x: 1 }, b: 2, extra: "hi" });
    expect(differences).toEqual([
      { stepKey: "b", change: "changed", expected: 1, actual: 2 },
      { stepKey: "gone", change: "missing", expected: true },
      { stepKey: "extra", change: "new", actual: "hi" },
    ]);
  });

  it("passes with only new steps, fails on anything else", () => {
    expect(testPassed([{ stepKey: "x", change: "new" }], true)).toBe(true);
    expect(testPassed([{ stepKey: "x", change: "changed" }], true)).toBe(false);
    expect(testPassed([], false)).toBe(false);
    expect(testPassed(compareOutputs({}, {}, ["post"]), true)).toBe(false);
  });
});
