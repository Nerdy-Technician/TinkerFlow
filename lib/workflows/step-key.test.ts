import { describe, expect, it } from "vitest";
import { actionKeyBase, automaticStepKey, keyIsAutomatic, uniqueStepKey } from "./step-key";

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

describe("keys from curated labels", () => {
  it("snake-cases a label", () => {
    expect(actionKeyBase({ operationId: "post_api_v1_message", label: "Publish message" })).toBe("publish_message");
    expect(actionKeyBase({ operationId: "x", label: "  Get state (one entity)! " })).toBe("get_state_one_entity");
  });

  it("falls back to the operationId", () => {
    expect(actionKeyBase({ operationId: "get_api_v3_release", label: "" })).toBe("get_api_v3_release");
    expect(actionKeyBase({ operationId: "get_api_v3_release" })).toBe("get_api_v3_release");
  });

  it("never starts with a digit", () => {
    expect(actionKeyBase({ operationId: "x", label: "2FA status" })).toBe("step_2fa_status");
  });
});
