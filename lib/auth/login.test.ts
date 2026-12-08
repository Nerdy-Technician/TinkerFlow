import { describe, expect, it } from "vitest";
import { hashPassword, isOidcConfigured, signInOrBootstrap, verifyPassword } from "./login";

describe("local login", () => {
  it("accepts the password that was hashed", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("creates the first user and then requires that password", async () => {
    const users: { email: string; passwordHash: string }[] = [];
    const created = await signInOrBootstrap(
      { email: "ada@example.com", password: "bench-lamp" },
      {
        countUsers: async () => users.length,
        findByEmail: async (email) => users.find((user) => user.email === email) ?? null,
        createUser: async (user) => {
          users.push(user);
          return user;
        },
      },
    );
    expect(created?.email).toBe("ada@example.com");
    expect(users[0]?.passwordHash).not.toContain("bench-lamp");

    const again = await signInOrBootstrap(
      { email: "ada@example.com", password: "bench-lamp" },
      {
        countUsers: async () => users.length,
        findByEmail: async (email) => users.find((user) => user.email === email) ?? null,
        createUser: async (user) => user,
      },
    );
    expect(again?.email).toBe("ada@example.com");

    const stranger = await signInOrBootstrap(
      { email: "other@example.com", password: "nope" },
      {
        countUsers: async () => users.length,
        findByEmail: async () => null,
        createUser: async (user) => user,
      },
    );
    expect(stranger).toBeNull();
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
