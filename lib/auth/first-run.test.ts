import { describe, expect, it } from "vitest";
import { claimFirstAdmin, MIN_PASSWORD_LENGTH, setupTokenMatches, validateFirstAdmin } from "./first-run";
import { verifyPassword } from "./login";

const good = { name: "Ada Lovelace", email: " Ada@Example.com ", password: "correct horse battery", confirm: "correct horse battery" };

describe("validateFirstAdmin", () => {
  it("accepts a complete form and normalises the email", () => {
    expect(validateFirstAdmin(good)).toEqual({ ok: true, value: { name: "Ada Lovelace", email: "ada@example.com", password: "correct horse battery" } });
  });

  it("needs a name and a valid email", () => {
    const result = validateFirstAdmin({ ...good, name: "  ", email: "not-an-email" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.name).toBeDefined();
      expect(result.errors.email).toBeDefined();
    }
  });

  it(`needs a password of at least ${MIN_PASSWORD_LENGTH} characters, typed the same twice`, () => {
    const short = validateFirstAdmin({ ...good, password: "short", confirm: "short" });
    expect(short.ok === false && short.errors.password).toBeTruthy();
    const mismatch = validateFirstAdmin({ ...good, confirm: "correct horse battery!" });
    expect(mismatch.ok === false && mismatch.errors.confirm).toBeTruthy();
  });
});

describe("setupTokenMatches", () => {
  it("allows anything when no token is configured", () => {
    expect(setupTokenMatches(undefined, "")).toBe(true);
    expect(setupTokenMatches("", "whatever")).toBe(true);
  });

  it("requires the exact token when one is configured", () => {
    expect(setupTokenMatches("s3cret-token", "s3cret-token")).toBe(true);
    expect(setupTokenMatches("s3cret-token", " s3cret-token ")).toBe(true);
    expect(setupTokenMatches("s3cret-token", "s3cret-tokem")).toBe(false);
    expect(setupTokenMatches("s3cret-token", "")).toBe(false);
  });
});

describe("claimFirstAdmin", () => {
  it("creates an admin with a hashed password when there are no users", async () => {
    const created: { email: string; name: string; passwordHash: string }[] = [];
    const result = await claimFirstAdmin({ name: "Ada", email: "ada@example.com", password: "correct horse battery" }, { insertIfFirst: async (user) => (created.push(user), true) });
    expect(result).toEqual({ ok: true, email: "ada@example.com" });
    expect(created[0]?.passwordHash).not.toContain("correct horse");
    expect(await verifyPassword("correct horse battery", created[0]!.passwordHash)).toBe(true);
  });

  it("refuses once an account already exists", async () => {
    const result = await claimFirstAdmin({ name: "Mallory", email: "m@example.com", password: "correct horse battery" }, { insertIfFirst: async () => false });
    expect(result).toEqual({ ok: false, reason: "taken" });
  });
});
