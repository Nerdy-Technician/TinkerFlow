import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { runs } from "@/lib/db/schema";

export async function GET() {
  const rows = await getDb()
    .select({ status: runs.status, value: sql<number>`count(*)::int` })
    .from(runs)
    .groupBy(runs.status);
  const lines = ["# HELP tinkerflow_runs Runs by status", "# TYPE tinkerflow_runs gauge"];
  for (const row of rows) lines.push(`tinkerflow_runs{status="${row.status}"} ${row.value}`);
  if (rows.length === 0) lines.push(`tinkerflow_runs{status="queued"} 0`);
  return new Response(`${lines.join("\n")}\n`, { headers: { "content-type": "text/plain; version=0.0.4" } });
}
