import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, reencrypt, rotateRows } from "./crypto";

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

describe("key ids and rotation", () => {
  const oldKey = Buffer.alloc(32, 1).toString("base64");
  const newKey = Buffer.alloc(32, 2).toString("base64");

  it("prefixes new payloads with a key id", () => {
    expect(encryptSecret("x", key).startsWith("k1:")).toBe(true);
  });

  it("still reads legacy payloads without a prefix", () => {
    const legacy = encryptSecret("old", key).slice(3);
    expect(decryptSecret(legacy, key)).toBe("old");
  });

  it("falls back to the previous key", () => {
    const sealed = encryptSecret("value", oldKey);
    expect(() => decryptSecret(sealed, newKey)).toThrow();
    expect(decryptSecret(sealed, newKey, oldKey)).toBe("value");
  });

  it("re-encrypts under the new key only", () => {
    const moved = reencrypt(encryptSecret("value", oldKey), { key: oldKey }, newKey);
    expect(decryptSecret(moved, newKey)).toBe("value");
    expect(() => decryptSecret(moved, oldKey)).toThrow();
  });

  it("rotates every row or none", () => {
    const good = { id: "a", ciphertext: encryptSecret("a", oldKey) };
    const bad = { id: "b", ciphertext: "k1:not.a.payload" };
    expect(rotateRows([good], { key: oldKey }, newKey)).toHaveLength(1);
    expect(() => rotateRows([good, bad], { key: oldKey }, newKey)).toThrow(/b/);
  });
});
