import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./crypto";

const key = Buffer.alloc(32, 7).toString("base64");

describe("credential encryption", () => {
  it("round-trips a secret and does not store the plaintext", () => {
    const encrypted = encryptSecret("super-secret-token", key);
    expect(encrypted).not.toContain("super-secret-token");
    expect(decryptSecret(encrypted, key)).toBe("super-secret-token");
  });

  it("produces a different payload each time", () => {
    expect(encryptSecret("same", key)).not.toBe(encryptSecret("same", key));
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => encryptSecret("x", Buffer.from("short").toString("base64"))).toThrow(/32/);
  });
});
