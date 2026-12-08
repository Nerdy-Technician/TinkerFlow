import { describe, expect, it } from "vitest";
import { automaticStepKey, keyIsAutomatic, uniqueStepKey } from "./step-key";

describe("step keys", () => {
  it("treats the generated key and a numeric suffix as automatic", () => {
    expect(automaticStepKey("get_api_v3_release")).toBe("get_api_v3_release");
    expect(keyIsAutomatic("get_api_v3_release", "get_api_v3_release")).toBe(true);
    expect(keyIsAutomatic("get_api_v3_release2", "get_api_v3_release")).toBe(true);
    expect(keyIsAutomatic("fetch_releases", "get_api_v3_release")).toBe(false);
  });

  it("picks the next free suffix", () => {
    expect(uniqueStepKey("list", ["list", "list2"])).toBe("list3");
  });
});
