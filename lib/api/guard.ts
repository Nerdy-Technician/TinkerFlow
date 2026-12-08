import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { apiTokens } from "../db/schema";

export async function requireApiToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const db = getDb();
  const [row] = await db.select().from(apiTokens).where(eq(apiTokens.tokenHash, tokenHash));
  if (!row) return null;
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.id));
  return row;
}
