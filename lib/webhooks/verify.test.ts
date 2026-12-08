import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhook } from "./verify";

describe("verifyWebhook", () => {
  it("accepts a matching header token and a GitHub-style signature", () => {
    const token = "secret-token";
    const header = new Request("https://flow.example/hook", { headers: { "X-TinkerFlow-Token": token } });
    expect(verifyWebhook(header, "", { token, verify: "header", header: "" })).toBeNull();
    expect(verifyWebhook(header, "", { token, verify: "header", header: "X-Other" })).toMatch(/did not match/);

    const body = "{\"ok\":true}";
    const digest = createHmac("sha256", token).update(body).digest("hex");
    const signed = new Request("https://flow.example/hook", { headers: { "X-Hub-Signature-256": `sha256=${digest}` } });
    expect(verifyWebhook(signed, body, { token, verify: "hmac", header: "" })).toBeNull();
    expect(verifyWebhook(signed, "other", { token, verify: "hmac", header: "" })).toMatch(/signature/);
  });
});
