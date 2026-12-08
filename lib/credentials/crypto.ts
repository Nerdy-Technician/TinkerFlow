import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const KEY_ID = "k1:";

function keyBytes(key: string): Buffer {
  const bytes = Buffer.from(key, "base64");
  if (bytes.length !== 32) {
    throw new Error("CREDENTIALS_KEY must decode to 32 bytes");
  }
  return bytes;
}

export function encryptSecret(plaintext: string, key: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(key), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return KEY_ID + [iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(".");
}

function decryptWith(payload: string, key: string): string {
  const [iv, tag, ciphertext] = payload.split(".");
  if (!iv || !tag || !ciphertext) throw new Error("Secret payload is invalid");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(key), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

// Payloads saved before key ids existed have no prefix and use the current key.
// During a rotation, CREDENTIALS_KEY_PREVIOUS still opens values the rotation hasn't reached.
export function decryptSecret(payload: string, key: string, previousKey = process.env.CREDENTIALS_KEY_PREVIOUS): string {
  const body = payload.startsWith(KEY_ID) ? payload.slice(KEY_ID.length) : payload;
  try {
    return decryptWith(body, key);
  } catch (error) {
    if (!previousKey) throw error;
    return decryptWith(body, previousKey);
  }
}

export function reencrypt(payload: string, from: { key: string; previous?: string }, to: string): string {
  return encryptSecret(decryptSecret(payload, from.key, from.previous ?? ""), to);
}

// Re-encrypts every row before anything is written, so one unreadable value stops the whole rotation.
export function rotateRows(rows: { id: string; ciphertext: string }[], from: { key: string; previous?: string }, to: string): { id: string; ciphertext: string }[] {
  return rows.map((row) => {
    try {
      return { id: row.id, ciphertext: reencrypt(row.ciphertext, from, to) };
    } catch {
      throw new Error(`Value ${row.id} can't be decrypted with the old key. Nothing was changed.`);
    }
  });
}
