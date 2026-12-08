import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_MS = 30_000;

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateSecret(): string {
  return base32Encode(randomBytes(20));
}

// RFC 6238 with SHA-1, 30-second steps and 6 digits: what every authenticator app expects.
export function totp(secret: string, at: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / STEP_MS)));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 15;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

export function verifyTotp(secret: string, code: string, at: number): boolean {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  return [0, -1, 1].some((step) => timingSafeEqual(Buffer.from(totp(secret, at + step * STEP_MS)), Buffer.from(clean)));
}

export function otpauthUri(secret: string, email: string): string {
  return `otpauth://totp/TinkerFlow:${encodeURIComponent(email)}?secret=${secret}&issuer=TinkerFlow`;
}

const hashCode = (code: string) => createHash("sha256").update(code.trim().toLowerCase()).digest("hex");

export function makeRecoveryCodes(): { plain: string[]; hashed: string[] } {
  const plain = Array.from({ length: 10 }, () => {
    const raw = randomBytes(8).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "0").slice(0, 8);
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  });
  return { plain, hashed: plain.map(hashCode) };
}

// Returns the codes left after using this one, or null when it doesn't match any.
export function spendRecoveryCode(hashed: string[], code: string): string[] | null {
  const target = hashCode(code);
  const index = hashed.indexOf(target);
  if (index < 0) return null;
  return hashed.filter((_, position) => position !== index);
}
