import { describe, expect, it } from "vitest";
import { credentialStatus } from "./credential-status";

const saved = { authType: "apiKey", hasSecret: true, credentialCount: 0, lastCall: null };

describe("credentialStatus", () => {
  it("needs nothing when the app takes no auth", () => {
    expect(credentialStatus({ ...saved, authType: "none", hasSecret: false })).toBe("not-needed");
  });

  it("is missing when an app needs a key and has none", () => {
    expect(credentialStatus({ ...saved, hasSecret: false })).toBe("missing");
  });

  it("is untested until a workflow calls the app", () => {
    expect(credentialStatus(saved)).toBe("untested");
  });

  it("follows the last call", () => {
    expect(credentialStatus({ ...saved, lastCall: { status: "succeeded", error: null } })).toBe("working");
    expect(credentialStatus({ ...saved, lastCall: { status: "failed", error: "HTTP 401 Unauthorized" } })).toBe("rejected");
  });

  it("does not blame the credential for unrelated failures", () => {
    expect(credentialStatus({ ...saved, lastCall: { status: "failed", error: "connect ECONNREFUSED" } })).toBe("untested");
  });

  it("counts extra per-tenant credentials", () => {
    expect(credentialStatus({ ...saved, hasSecret: false, credentialCount: 1, lastCall: { status: "succeeded", error: null } })).toBe("working");
  });
});
