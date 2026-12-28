import { describe, expect, it } from "vitest";
import { decideExternalSignIn, defaultSettings, normalizeDomains, parseSettings } from "./values";

describe("parseSettings", () => {
  it("fills defaults and rejects bad values", () => {
    expect(parseSettings(null)).toEqual(defaultSettings);
    const parsed = parseSettings({ instanceName: "  ", runRetentionDays: -4, externalDefaultRole: "root", allowLocalSignIn: "no" });
    expect(parsed.instanceName).toBe("TinkerFlow");
    expect(parsed.runRetentionDays).toBe(30);
    expect(parsed.externalDefaultRole).toBe("viewer");
    expect(parsed.allowLocalSignIn).toBe(true);
  });
});

describe("normalizeDomains", () => {
  it("lowercases, strips @, dedupes, and drops junk", () => {
    expect(normalizeDomains("@Example.com, corp.example.com example.com nope")).toEqual(["example.com", "corp.example.com"]);
  });
});

describe("decideExternalSignIn", () => {
  const settings = { ...defaultSettings, allowedEmailDomains: ["example.com"] };

  it("refuses everyone until first-run setup has created an admin", () => {
    expect(decideExternalSignIn({ email: "a@example.com", existing: null, userCount: 0, settings })).toEqual({ allow: false, reason: "setup_first" });
  });

  it("refuses disabled accounts", () => {
    expect(decideExternalSignIn({ email: "a@example.com", existing: { disabled: true }, userCount: 3, settings })).toEqual({ allow: false, reason: "disabled" });
  });

  it("creates new users with the default role inside allowed domains", () => {
    expect(decideExternalSignIn({ email: "b@example.com", existing: null, userCount: 3, settings })).toEqual({ allow: true, create: { role: "viewer" } });
    expect(decideExternalSignIn({ email: "b@other.org", existing: null, userCount: 3, settings })).toEqual({ allow: false, reason: "domain" });
  });

  it("refuses strangers when auto-create is off", () => {
    expect(decideExternalSignIn({ email: "b@example.com", existing: null, userCount: 3, settings: { ...settings, externalAutoCreate: false } })).toEqual({
      allow: false,
      reason: "not_invited",
    });
  });
});
