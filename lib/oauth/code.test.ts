import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildAuthorizeUrl, needsRefresh, parseTokenResponse, pkcePair } from "./code";

describe("oauth authorization code helpers", () => {
  it("builds a PKCE challenge from the verifier", () => {
    const { verifier, challenge } = pkcePair();
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
  });

  it("builds the authorize url", () => {
    const url = new URL(
      buildAuthorizeUrl({
        authorizeUrl: "https://login.example.com/authorize?tenant=x",
        clientId: "abc",
        redirectUri: "http://localhost:3000/api/oauth/callback",
        scope: "offline_access tickets.read",
        state: "s1",
        challenge: "c1",
      }),
    );
    expect(url.searchParams.get("tenant")).toBe("x");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toBe("offline_access tickets.read");
    expect(() => buildAuthorizeUrl({ authorizeUrl: "javascript:alert(1)", clientId: "", redirectUri: "", state: "", challenge: "" })).toThrow();
  });

  it("parses tokens and keeps the old refresh token when none is returned", () => {
    expect(parseTokenResponse({ access_token: "a", refresh_token: "r", expires_in: 3600 }, 1000)).toEqual({
      accessToken: "a",
      refreshToken: "r",
      expiresAt: 3_601_000,
    });
    expect(parseTokenResponse({ access_token: "b" }, 0, "old").refreshToken).toBe("old");
    expect(() => parseTokenResponse({ error: "invalid_grant" }, 0)).toThrow(/access_token/);
  });

  it("refreshes only near expiry and only with a refresh token", () => {
    expect(needsRefresh({ expiresAt: 100_000, refreshToken: "r" }, 50_000)).toBe(true);
    expect(needsRefresh({ expiresAt: 500_000, refreshToken: "r" }, 50_000)).toBe(false);
    expect(needsRefresh({ expiresAt: 100_000 }, 50_000)).toBe(false);
  });
});
