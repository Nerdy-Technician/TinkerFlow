import { eq, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { rateLimits } from "../db/schema";

type Window = { windowStart: Date; hits: number };
type Decision = { allowed: boolean; next: Window; retryAfterSec: number };

// Fixed windows: a bucket counts hits until its window ends, then starts again at 1.
export function decideWindow(row: Window | null, now: Date, windowMs: number, limit: number): Decision {
  if (!row || now.getTime() - row.windowStart.getTime() >= windowMs) return { allowed: true, next: { windowStart: now, hits: 1 }, retryAfterSec: 0 };
  const next = { windowStart: row.windowStart, hits: row.hits + 1 };
  if (next.hits <= limit) return { allowed: true, next, retryAfterSec: 0 };
  return { allowed: false, next, retryAfterSec: Math.ceil((row.windowStart.getTime() + windowMs - now.getTime()) / 1000) };
}

// A client can write anything into X-Forwarded-For, so only the entries added by
// proxies we trust count. With one reverse proxy (the default), that's the last entry.
export function clientIp(headers: Headers, trustedHops = Number(process.env.TRUST_PROXY_HOPS ?? 1)): string {
  if (!Number.isInteger(trustedHops) || trustedHops <= 0) return "unknown";
  const chain = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (chain.length >= trustedHops) return chain[chain.length - trustedHops]!;
  return headers.get("x-real-ip")?.trim() || "unknown";
}

// Counts one hit atomically, in Postgres so every web process shares the count.
export async function hit(bucket: string, limit: number, windowMs: number): Promise<{ allowed: boolean; retryAfterSec: number; hits: number }> {
  const [row] = await getDb()
    .insert(rateLimits)
    .values({ bucket, windowStart: sql`now()`, hits: 1 })
    .onConflictDoUpdate({
      target: rateLimits.bucket,
      set: {
        windowStart: sql`CASE WHEN ${rateLimits.windowStart} <= now() - make_interval(secs => ${windowMs / 1000}) THEN now() ELSE ${rateLimits.windowStart} END`,
        hits: sql`CASE WHEN ${rateLimits.windowStart} <= now() - make_interval(secs => ${windowMs / 1000}) THEN 1 ELSE ${rateLimits.hits} + 1 END`,
      },
    })
    .returning({ windowStart: rateLimits.windowStart, hits: rateLimits.hits });
  if (!row || row.hits <= limit) return { allowed: true, retryAfterSec: 0, hits: row?.hits ?? 1 };
  return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((row.windowStart.getTime() + windowMs - Date.now()) / 1000)), hits: row.hits };
}

// Reads a bucket without counting, for checks like "is this sign-in locked?".
export async function isLimited(bucket: string, limit: number, windowMs: number): Promise<boolean> {
  const [row] = await getDb().select().from(rateLimits).where(eq(rateLimits.bucket, bucket));
  if (!row) return false;
  return Date.now() - row.windowStart.getTime() < windowMs && row.hits >= limit;
}

export async function clearLimit(bucket: string): Promise<void> {
  await getDb().delete(rateLimits).where(eq(rateLimits.bucket, bucket));
}

export async function pruneLimits(): Promise<void> {
  await getDb().delete(rateLimits).where(lt(rateLimits.windowStart, new Date(Date.now() - 60 * 60_000)));
}

export const LOGIN_LIMIT = 10;
export const LOGIN_WINDOW_MS = 15 * 60_000;
export const PUBLIC_LIMIT = 60;
export const PUBLIC_WINDOW_MS = 60_000;

export function tooManyRequests(retryAfterSec: number): Response {
  return Response.json({ error: "Too many requests. Try again shortly." }, { status: 429, headers: { "Retry-After": String(retryAfterSec) } });
}
