import { describe, expect, it } from "vitest";
import { setupState } from "./setup";

const ready = { baseUrl: "http://radarr.lan", authType: "apiKey", hasSecret: true, credentialCount: 0, authOptional: false };

describe("setupState", () => {
  it("is ready with a base URL and a credential", () => {
    expect(setupState(ready)).toBe("ready");
  });

  it("needs a base URL first", () => {
    expect(setupState({ ...ready, baseUrl: "" })).toBe("no-url");
  });

  it("needs a credential unless the app takes none or it's optional", () => {
    expect(setupState({ ...ready, hasSecret: false })).toBe("no-credential");
    expect(setupState({ ...ready, hasSecret: false, credentialCount: 2 })).toBe("ready");
    expect(setupState({ ...ready, hasSecret: false, authType: "none" })).toBe("ready");
    expect(setupState({ ...ready, hasSecret: false, authOptional: true })).toBe("ready");
  });
});
