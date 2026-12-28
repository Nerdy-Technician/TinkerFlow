import { describe, expect, it } from "vitest";
import { errorHint, hintHref } from "./error-hint";

describe("errorHint", () => {
  it("points auth failures at the credential", () => {
    expect(errorHint("HTTP 401 Unauthorized")?.fix).toBe("credential");
    expect(errorHint("403 Forbidden")?.fix).toBe("credential");
  });

  it("points connection failures at the app", () => {
    expect(errorHint("getaddrinfo ENOTFOUND rmm.local")?.fix).toBe("app");
    expect(errorHint("connect ECONNREFUSED 10.0.0.2:443")?.text).toMatch(/connect/);
    expect(errorHint("HTTP 429 Too Many Requests")?.text).toMatch(/rate limiting/);
  });

  it("points input problems at the workflow", () => {
    expect(errorHint("HTTP 422 Unprocessable Entity")?.fix).toBe("workflow");
  });

  it("has nothing to say about unknown errors", () => {
    expect(errorHint("Stopped")).toBeNull();
    expect(errorHint(null)).toBeNull();
  });
});

describe("hintHref", () => {
  it("links to the app's credentials when the step called an app", () => {
    expect(hintHref({ text: "", fix: "credential" }, { integrationId: "app1", workflowId: "wf" })).toBe("/integrations/app1#credentials");
  });

  it("falls back to the credentials page or the workflow", () => {
    expect(hintHref({ text: "", fix: "credential" }, { integrationId: null, workflowId: "wf" })).toBe("/credentials");
    expect(hintHref({ text: "", fix: "workflow" }, { integrationId: null, workflowId: "wf" })).toBe("/workflows/wf");
  });
});
