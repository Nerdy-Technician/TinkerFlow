import { describe, expect, it } from "vitest";
import { base32Encode, generateSecret, makeRecoveryCodes, otpauthUri, totp, spendRecoveryCode, verifyTotp } from "./totp";

const rfcSecret = base32Encode(Buffer.from("12345678901234567890", "ascii"));

describe("totp", () => {
  it("matches the RFC 6238 SHA-1 vectors", () => {
    expect(totp(rfcSecret, 59_000)).toBe("287082");
    expect(totp(rfcSecret, 1_111_111_109_000)).toBe("081804");
  });

  it("accepts the previous step and refuses two steps back", () => {
    const now = 1_111_111_109_000;
    expect(verifyTotp(rfcSecret, totp(rfcSecret, now - 30_000), now)).toBe(true);
    expect(verifyTotp(rfcSecret, totp(rfcSecret, now - 60_000), now)).toBe(false);
    expect(verifyTotp(rfcSecret, "12345", now)).toBe(false);
  });

  it("makes a 32-character base32 secret", () => {
    expect(generateSecret()).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("builds an otpauth URI", () => {
    expect(otpauthUri("ABC", "a b@example.com")).toBe("otpauth://totp/TinkerFlow:a%20b%40example.com?secret=ABC&issuer=TinkerFlow");
  });
});

describe("recovery codes", () => {
  it("works once per code", () => {
    const { plain, hashed } = makeRecoveryCodes();
    expect(plain).toHaveLength(10);
    expect(plain[0]).toMatch(/^[a-z0-9]{4}-[a-z0-9]{4}$/);
    const remaining = spendRecoveryCode(hashed, plain[0]!);
    expect(remaining).toHaveLength(9);
    expect(spendRecoveryCode(remaining!, plain[0]!)).toBeNull();
    expect(spendRecoveryCode(hashed, "nope-nope")).toBeNull();
  });
});
