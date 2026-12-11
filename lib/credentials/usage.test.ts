import { describe, expect, it } from "vitest";
import { credentialKey, credentialUsage } from "./usage";

describe("credentialUsage", () => {
  it("counts the app credential for steps that name no other", () => {
    const usage = credentialUsage(
      [
        { workflowId: "w1", integrationId: "app", credentialId: null, config: {} },
        { workflowId: "w2", integrationId: "app", credentialId: "c1", config: {} },
        { workflowId: "w1", integrationId: "app", credentialId: null, config: {} },
      ],
      [],
    );
    expect([...(usage.get(credentialKey("app", "app")) ?? [])]).toEqual(["w1"]);
    expect([...(usage.get(credentialKey("extra", "c1")) ?? [])]).toEqual(["w2"]);
  });

  it("finds credentials named in step config and on the IMAP trigger", () => {
    const usage = credentialUsage([{ workflowId: "w1", integrationId: null, credentialId: null, config: { credentialId: "smtp" } }], [{ id: "w3", imapCredentialId: "imap" }]);
    expect(usage.get(credentialKey("extra", "smtp"))?.has("w1")).toBe(true);
    expect(usage.get(credentialKey("extra", "imap"))?.has("w3")).toBe(true);
  });
});
