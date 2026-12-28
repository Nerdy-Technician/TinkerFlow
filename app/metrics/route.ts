import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { runs } from "@/lib/db/schema";
import { workerHealth } from "@/lib/runs/health";

function authorized(request: Request) {
  const token = process.env.METRICS_TOKEN;
  if (!token) return true;
  const given = Buffer.from((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function label(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized\n", { status: 401, headers: { "www-authenticate": "Bearer" } });
  const rows = await getDb()
    .select({ status: runs.status, value: sql<number>`count(*)::int` })
    .from(runs)
    .groupBy(runs.status);
  const recent = await getDb()
    .select({
      status: runs.status,
      value: sql<number>`count(*)::int`,
      seconds: sql<number>`coalesce(sum(extract(epoch from (${runs.finishedAt} - ${runs.startedAt}))), 0)::float`,
    })
    .from(runs)
    .where(sql`${runs.finishedAt} > now() - interval '24 hours'`)
    .groupBy(runs.status);
  const health = await workerHealth();
  const lines = ["# HELP tinkerflow_runs Runs by status", "# TYPE tinkerflow_runs gauge"];
  for (const row of rows) lines.push(`tinkerflow_runs{status="${label(row.status)}"} ${row.value}`);
  if (rows.length === 0) lines.push(`tinkerflow_runs{status="queued"} 0`);
  lines.push("# HELP tinkerflow_runs_finished_24h Runs that finished in the last 24 hours, by status", "# TYPE tinkerflow_runs_finished_24h gauge");
  for (const row of recent) lines.push(`tinkerflow_runs_finished_24h{status="${label(row.status)}"} ${row.value}`);
  lines.push("# HELP tinkerflow_run_seconds_24h Total run time of runs that finished in the last 24 hours, by status", "# TYPE tinkerflow_run_seconds_24h gauge");
  for (const row of recent) lines.push(`tinkerflow_run_seconds_24h{status="${label(row.status)}"} ${Number(row.seconds).toFixed(3)}`);
  lines.push("# HELP tinkerflow_queue_oldest_seconds Age of the oldest queued run, 0 when the queue is empty", "# TYPE tinkerflow_queue_oldest_seconds gauge", `tinkerflow_queue_oldest_seconds ${health.oldestQueuedSeconds ?? 0}`);
  lines.push("# HELP tinkerflow_workers_online Workers that checked in within 30 seconds", "# TYPE tinkerflow_workers_online gauge", `tinkerflow_workers_online ${health.online}`);
  lines.push("# HELP tinkerflow_pool_workers_online Online workers per pool (WORKER_LABELS); the default pool is blank", "# TYPE tinkerflow_pool_workers_online gauge");
  for (const pool of health.pools) lines.push(`tinkerflow_pool_workers_online{pool="${label(pool.name)}"} ${pool.online}`);
  const workerLabels = (worker: (typeof health.workers)[number]) => `worker="${label(worker.id)}",host="${label(worker.hostname)}",pools="${label(worker.labels)}"`;
  lines.push("# HELP tinkerflow_worker_up 1 when the worker checked in within 30 seconds", "# TYPE tinkerflow_worker_up gauge");
  for (const worker of health.workers) lines.push(`tinkerflow_worker_up{${workerLabels(worker)}} ${worker.online ? 1 : 0}`);
  lines.push("# HELP tinkerflow_worker_runs_processed Runs this worker has processed since it started", "# TYPE tinkerflow_worker_runs_processed counter");
  for (const worker of health.workers) lines.push(`tinkerflow_worker_runs_processed{${workerLabels(worker)}} ${worker.runsProcessed}`);
  return new Response(`${lines.join("\n")}\n`, { headers: { "content-type": "text/plain; version=0.0.4", "cache-control": "no-store" } });
}
