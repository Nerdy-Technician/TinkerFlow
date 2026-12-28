import { and, desc, eq, gte, sql } from "drizzle-orm";
import { tenantFilter, type Scope } from "../auth/scope";
import { getDb } from "../db/client";
import { runs, tenants, workflows } from "../db/schema";
import { fillDays, rangeStart, type DayPoint } from "./summary";

const succeeded = sql<number>`count(*) filter (where ${runs.status} = 'succeeded')::int`;
const failed = sql<number>`count(*) filter (where ${runs.status} = 'failed')::int`;
const minutes = sql<number>`coalesce(sum(${runs.minutesSaved}), 0)::int`;

// Runs, outcomes and time saved over the last `days` days, optionally for one tenant.
export async function timeSavedReport({ days, tenantId, scope }: { days: number; tenantId?: string; scope: Scope }) {
  const db = getDb();
  const start = rangeStart(days);
  const where = and(gte(runs.createdAt, start), tenantFilter(scope, runs.tenantId), tenantId ? eq(runs.tenantId, tenantId) : undefined);

  const [totals] = await db.select({ runs: sql<number>`count(*)::int`, succeeded, failed, minutes }).from(runs).where(where);

  const day = sql<string>`to_char(date_trunc('day', ${runs.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const daily = await db.select({ day, minutes, runs: sql<number>`count(*)::int` }).from(runs).where(where).groupBy(day);

  const topWorkflows = await db
    .select({ id: workflows.id, name: workflows.name, minutesPerRun: workflows.minutesSaved, runs: sql<number>`count(*)::int`, succeeded, failed, minutes })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(where)
    .groupBy(workflows.id)
    .orderBy(desc(minutes), desc(sql`count(*)`))
    .limit(8);

  const byTenant = tenantId
    ? []
    : await db
        .select({ id: tenants.id, name: tenants.name, runs: sql<number>`count(*)::int`, succeeded, failed, minutes })
        .from(runs)
        .innerJoin(tenants, eq(runs.tenantId, tenants.id))
        .where(where)
        .groupBy(tenants.id)
        .orderBy(desc(minutes), desc(sql`count(*)`));

  return {
    start,
    totals: totals ?? { runs: 0, succeeded: 0, failed: 0, minutes: 0 },
    daily: fillDays(daily as DayPoint[], start, days),
    topWorkflows,
    byTenant,
  };
}
