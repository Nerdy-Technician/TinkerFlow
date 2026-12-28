import { describe, expect, it } from "vitest";
import { hashPassword, isOidcConfigured, signInLocal, verifyPassword } from "./login";

describe("local login", () => {
  it("accepts the password that was hashed", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("signs in an existing user with the right password only", async () => {
    const store = { findByEmail: async (email: string) => (email === "ada@example.com" ? { email, passwordHash: await hashPassword("bench-lamp-lantern") } : null) };
    expect(await signInLocal({ email: " Ada@Example.com ", password: "bench-lamp-lantern" }, store)).toEqual({ email: "ada@example.com" });
    expect(await signInLocal({ email: "ada@example.com", password: "wrong" }, store)).toBeNull();
  });

  it("never creates an account, even on an empty instance", async () => {
    // The first admin is created by the first-run wizard, not by the sign-in form.
    expect(await signInLocal({ email: "first@example.com", password: "anything-at-all" }, { findByEmail: async () => null })).toBeNull();
  });
});

describe("isOidcConfigured", () => {
  it("is false unless issuer, client id, and client secret are set", () => {
    expect(isOidcConfigured({})).toBe(false);
    expect(isOidcConfigured({ AUTH_OIDC_ISSUER: "https://idp.example" })).toBe(false);
    expect(
      isOidcConfigured({
        AUTH_OIDC_ISSUER: "https://idp.example",
        AUTH_OIDC_CLIENT_ID: "tinkerflow",
        AUTH_OIDC_CLIENT_SECRET: "secret",
      }),
    ).toBe(true);
  });
});
