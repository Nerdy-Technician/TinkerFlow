import { desc } from "drizzle-orm";
import { getDb, getSql } from "../db/client";
import { workerHeartbeats } from "../db/schema";

// Workers beat every 10 seconds; three missed beats means it is gone.
export const onlineWindowMs = 30_000;

export type WorkerRow = { id: string; hostname: string; startedAt: Date; seenAt: Date; runsProcessed: number; labels: string };

export type WorkerHealth = {
  online: number;
  workers: (WorkerRow & { online: boolean })[];
  pools: { name: string; online: number }[];
  queued: number;
  running: number;
  oldestQueuedSeconds: number | null;
  state: "ok" | "idle" | "down" | "backlog";
};

// A pool is a worker label. Blank means the default pool, "*" takes every pool.
export function poolsFrom(workers: { labels: string; online: boolean }[]): { name: string; online: number }[] {
  const pools = new Map<string, number>([["", 0]]);
  for (const worker of workers) {
    const labels = worker.labels.split(",").map((label) => label.trim()).filter(Boolean);
    for (const label of labels.length === 0 ? [""] : labels) pools.set(label, (pools.get(label) ?? 0) + (worker.online ? 1 : 0));
  }
  return [...pools.entries()].map(([name, online]) => ({ name, online })).sort((left, right) => (left.name === "" ? -1 : right.name === "" ? 1 : left.name.localeCompare(right.name)));
}

export function healthState(online: number, queued: number, oldestQueuedSeconds: number | null): WorkerHealth["state"] {
  if (online === 0) return queued > 0 ? "down" : "idle";
  if (queued > 0 && (oldestQueuedSeconds ?? 0) > 300) return "backlog";
  return "ok";
}

export async function workerHealth(now = Date.now()): Promise<WorkerHealth> {
  const rows = await getDb().select().from(workerHeartbeats).orderBy(desc(workerHeartbeats.seenAt)).limit(50);
  const workers = rows.map((row) => ({ ...row, online: now - row.seenAt.getTime() < onlineWindowMs }));
  const [queue] = await getSql()<{ queued: number; running: number; oldest: Date | null }[]>`
    SELECT
      count(*) FILTER (WHERE status = 'queued')::int AS queued,
      count(*) FILTER (WHERE status = 'running')::int AS running,
      min(created_at) FILTER (WHERE status = 'queued') AS oldest
    FROM runs WHERE status IN ('queued', 'running')
  `;
  const online = workers.filter((worker) => worker.online).length;
  const oldestQueuedSeconds = queue?.oldest ? Math.max(0, Math.round((now - new Date(queue.oldest).getTime()) / 1000)) : null;
  return {
    online,
    workers,
    pools: poolsFrom(workers),
    queued: queue?.queued ?? 0,
    running: queue?.running ?? 0,
    oldestQueuedSeconds,
    state: healthState(online, queue?.queued ?? 0, oldestQueuedSeconds),
  };
}
