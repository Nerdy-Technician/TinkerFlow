import { hostname } from "node:os";
import { lt } from "drizzle-orm";
import { recordAudit } from "../audit";
import { getDb } from "../db/client";
import { runs, workerHeartbeats } from "../db/schema";
import { pruneLimits } from "../security/limits";
import { getSettings } from "../settings/store";

export async function beat(workerId: string, startedAt: Date, runsProcessed: number, labels = "") {
  const now = new Date();
  await getDb()
    .insert(workerHeartbeats)
    .values({ id: workerId, hostname: hostname(), startedAt, seenAt: now, runsProcessed, labels })
    .onConflictDoUpdate({ target: workerHeartbeats.id, set: { seenAt: now, runsProcessed, labels } });
}

export async function pruneExpiredRuns(): Promise<number> {
  await pruneLimits();
  const { runRetentionDays } = await getSettings();
  if (runRetentionDays <= 0) return 0;
  const cutoff = new Date(Date.now() - runRetentionDays * 86_400_000);
  const removed = await getDb().delete(runs).where(lt(runs.createdAt, cutoff)).returning({ id: runs.id });
  if (removed.length > 0) await recordAudit("worker", "runs.pruned", "", { days: runRetentionDays, removed: removed.length });
  return removed.length;
}
