import { describe, expect, it } from "vitest";
import { errorTargets } from "./error-targets";

describe("errorTargets", () => {
  it("runs the chosen error workflow, then every listener", () => {
    expect(errorTargets("failed", "chosen", ["listener"])).toEqual(["chosen", "listener"]);
  });

  it("runs a workflow once when it is both chosen and a listener", () => {
    expect(errorTargets("failed", "both", ["both", "other"])).toEqual(["both", "other"]);
  });

  it("never runs the failed workflow for itself", () => {
    expect(errorTargets("failed", "failed", ["failed"])).toEqual([]);
    expect(errorTargets("failed", null, [])).toEqual([]);
  });
});
