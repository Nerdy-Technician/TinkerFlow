import { and, asc, desc, eq, getTableColumns, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { tenantFilter, type Scope } from "../auth/scope";
import { getDb } from "../db/client";
import { appIconSrc } from "../icons/src";
import { integrations, operations, runSteps, runs, workflowEdges, workflowSteps, workflows } from "../db/schema";
import type { OperationChoice } from "./types";

export function tagsFromSpec(document: unknown): Map<string, string[]> {
  const tags = new Map<string, string[]>();
  const paths = document && typeof document === "object" ? (document as { paths?: Record<string, Record<string, { tags?: unknown }> | undefined> }).paths : undefined;
  if (!paths) return tags;
  for (const [path, item] of Object.entries(paths)) {
    if (!item) continue;
    for (const method of ["get", "post", "put", "patch", "delete", "head", "options"]) {
      const operation = item[method];
      const names = Array.isArray(operation?.tags) ? operation.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0) : [];
      tags.set(`${method.toUpperCase()} ${path}`, names);
    }
  }
  return tags;
}

export async function listOperations(): Promise<OperationChoice[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: operations.id,
      integrationId: integrations.id,
      integrationName: integrations.name,
      iconUrl: integrations.iconUrl,
      hasUpload: sql<boolean>`${integrations.iconBytes} is not null`,
      authType: integrations.authType,
      hasSecret: sql<boolean>`${integrations.secretCiphertext} is not null`,
      operationId: operations.operationId,
      method: operations.method,
      path: operations.path,
      summary: operations.summary,
      label: operations.label,
      description: operations.description,
      featured: operations.featured,
      parameters: operations.parameters,
      requestBodySchema: operations.requestBodySchema,
      hidden: operations.hidden,
    })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .orderBy(asc(integrations.name), asc(operations.path));
  const specs = await db.select({ id: integrations.id, rawSpec: integrations.rawSpec }).from(integrations);
  const byApp = new Map(specs.map((spec) => [spec.id, tagsFromSpec(spec.rawSpec)]));
  return rows.map((row) => ({
    id: row.id,
    integrationId: row.integrationId,
    integrationName: row.integrationName,
    iconSrc: appIconSrc({ id: row.integrationId, iconUrl: row.iconUrl, hasUpload: row.hasUpload }),
    operationId: row.operationId,
    method: row.method,
    path: row.path,
    summary: row.summary,
    label: row.label,
    description: row.description,
    featured: row.featured,
    authType: row.authType,
    hasSecret: row.hasSecret,
    tags: byApp.get(row.integrationId)?.get(`${row.method.toUpperCase()} ${row.path}`) ?? [],
    hidden: row.hidden,
    parameters: row.parameters,
    requestBodySchema: row.requestBodySchema,
  }));
}

export async function getWorkflow(id: string) {
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!workflow) return null;
  const steps = await db
    .select()
    .from(workflowSteps)
    .where(eq(workflowSteps.workflowId, id))
    .orderBy(asc(workflowSteps.position));
  const edges = await db.select().from(workflowEdges).where(eq(workflowEdges.workflowId, id));
  const recentRuns = await db.select().from(runs).where(eq(runs.workflowId, id)).orderBy(desc(runs.createdAt)).limit(10);
  return { workflow, steps, edges, recentRuns };
}

export type WorkflowSummary = {
  id: string;
  name: string;
  triggerType: string;
  cron: string | null;
  stepCount: number;
  apps: { id: string; name: string; iconSrc: string | null }[];
  lastRun: { id: string; status: string; createdAt: Date } | null;
  runCount: number;
  updatedAt: Date;
  folder: string;
  tags: string[];
  isTemplate: boolean;
  tenantMode: string;
  tenantId: string | null;
  activity: { day: string; succeeded: number; failed: number }[];
};

export const activityDays = 14;

export async function listWorkflowSummaries(): Promise<WorkflowSummary[]> {
  const db = getDb();
  const rows = await db.select().from(workflows).orderBy(desc(workflows.updatedAt));
  const stepRows = await db
    .select({
      workflowId: workflowSteps.workflowId,
      appId: integrations.id,
      appName: integrations.name,
      iconUrl: integrations.iconUrl,
      hasUpload: sql<boolean>`${integrations.iconBytes} is not null`,
    })
    .from(workflowSteps)
    .innerJoin(operations, eq(workflowSteps.operationId, operations.id))
    .innerJoin(integrations, eq(operations.integrationId, integrations.id));
  const latest = await db
    .selectDistinctOn([runs.workflowId], { workflowId: runs.workflowId, id: runs.id, status: runs.status, createdAt: runs.createdAt })
    .from(runs)
    .orderBy(runs.workflowId, desc(runs.createdAt));
  const counts = await db
    .select({ workflowId: runs.workflowId, value: sql<number>`count(*)::int` })
    .from(runs)
    .groupBy(runs.workflowId);
  const stepCounts = await db
    .select({ workflowId: workflowSteps.workflowId, value: sql<number>`count(*)::int` })
    .from(workflowSteps)
    .groupBy(workflowSteps.workflowId);
  const since = new Date(Date.now() - (activityDays - 1) * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);
  const daily = await db
    .select({
      workflowId: runs.workflowId,
      day: sql<string>`to_char(${runs.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      succeeded: sql<number>`count(*) filter (where ${runs.status} = 'succeeded')::int`,
      failed: sql<number>`count(*) filter (where ${runs.status} = 'failed')::int`,
    })
    .from(runs)
    .where(gte(runs.createdAt, since))
    .groupBy(runs.workflowId, sql`2`);

  return rows.map((workflow) => {
    const steps = stepRows.filter((row) => row.workflowId === workflow.id);
    const apps = new Map<string, WorkflowSummary["apps"][number]>();
    for (const step of steps) {
      if (!apps.has(step.appId)) {
        apps.set(step.appId, {
          id: step.appId,
          name: step.appName,
          iconSrc: appIconSrc({ id: step.appId, iconUrl: step.iconUrl, hasUpload: step.hasUpload }),
        });
      }
    }
    const last = latest.find((row) => row.workflowId === workflow.id);
    return {
      id: workflow.id,
      name: workflow.name,
      triggerType: workflow.triggerType,
      cron: workflow.cron,
      stepCount: stepCounts.find((row) => row.workflowId === workflow.id)?.value ?? 0,
      apps: [...apps.values()],
      lastRun: last ? { id: last.id, status: last.status, createdAt: last.createdAt } : null,
      runCount: counts.find((row) => row.workflowId === workflow.id)?.value ?? 0,
      updatedAt: workflow.updatedAt,
      folder: workflow.folder,
      tags: Array.isArray(workflow.tags) ? workflow.tags.filter((tag): tag is string => typeof tag === "string") : [],
      isTemplate: workflow.isTemplate,
      tenantMode: workflow.tenantMode,
      tenantId: workflow.tenantId,
      activity: activitySeries(daily.filter((row) => row.workflowId === workflow.id), since),
    };
  });
}

export function activitySeries(rows: { day: string; succeeded: number; failed: number }[], since: Date, days = activityDays) {
  const series = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(since.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
    const row = rows.find((item) => item.day === day);
    series.push({ day, succeeded: row?.succeeded ?? 0, failed: row?.failed ?? 0 });
  }
  return series;
}

// Failed runs that used up their retries and nobody has retried or dismissed yet.
export const deadLetter = "dead-letter";

export async function countDeadLetter(scope: Scope = { all: true }): Promise<number> {
  const [row] = await getDb().select({ value: sql<number>`count(*)::int` }).from(runs).where(and(isNotNull(runs.deadLetterAt), tenantFilter(scope, runs.tenantId)));
  return row?.value ?? 0;
}

export const runStatuses = ["queued", "running", "waiting", "succeeded", "failed", "cancelled"] as const;

export type RunFilter = { status?: string; workflowId?: string; from?: string; to?: string };

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;

// Dates come from <input type="date">, so they are whole days. "to" includes the whole of that day.
export function runDateRange(from?: string, to?: string): { from?: Date; to?: Date } {
  const start = from && dayPattern.test(from) ? new Date(`${from}T00:00:00Z`) : undefined;
  const end = to && dayPattern.test(to) ? new Date(new Date(`${to}T00:00:00Z`).getTime() + 86_400_000) : undefined;
  return { from: start && !Number.isNaN(start.getTime()) ? start : undefined, to: end && !Number.isNaN(end.getTime()) ? end : undefined };
}

export async function listRecentRuns(filter: RunFilter, page: number, scope: Scope = { all: true }, pageSize = 25) {
  const db = getDb();
  const range = runDateRange(filter.from, filter.to);
  const where = and(
    runStatuses.includes(filter.status as (typeof runStatuses)[number]) ? eq(runs.status, filter.status as string) : undefined,
    filter.status === deadLetter ? isNotNull(runs.deadLetterAt) : undefined,
    filter.workflowId && /^[0-9a-f-]{36}$/i.test(filter.workflowId) ? eq(runs.workflowId, filter.workflowId) : undefined,
    range.from ? gte(runs.createdAt, range.from) : undefined,
    range.to ? lt(runs.createdAt, range.to) : undefined,
    tenantFilter(scope, runs.tenantId),
  );
  const rows = await db
    .select({
      id: runs.id,
      status: runs.status,
      error: runs.error,
      attempt: runs.attempt,
      deadLetterAt: runs.deadLetterAt,
      source: runs.source,
      startedBy: runs.startedBy,
      createdAt: runs.createdAt,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
      workflowId: workflows.id,
      workflowName: workflows.name,
      triggerType: workflows.triggerType,
      ...stepTallies,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(where)
    .orderBy(desc(runs.createdAt))
    .limit(pageSize + 1)
    .offset(page * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

// Steps succeeded and failed in a run, against the steps the workflow has now. The rest were skipped.
const stepTallies = {
  stepsSucceeded: sql<number>`(select count(distinct rs.step_key)::int from run_steps rs where rs.run_id = "runs"."id" and rs.status = 'succeeded')`,
  stepsFailed: sql<number>`(select count(distinct rs.step_key)::int from run_steps rs where rs.run_id = "runs"."id" and rs.status = 'failed')`,
  stepsTotal: sql<number>`(select count(*)::int from workflow_steps ws where ws.workflow_id = "runs"."workflow_id")`,
};

export type FailedStep = { runId: string; stepKey: string; integrationId: string | null; integrationName: string | null; credentialId: string | null };

// For each failed run, the step that failed and the app it called, so the error hint can link to its credential.
export async function failedSteps(runIds: string[]): Promise<FailedStep[]> {
  if (runIds.length === 0) return [];
  const db = getDb();
  return db
    .selectDistinctOn([runSteps.runId], {
      runId: runSteps.runId,
      stepKey: runSteps.stepKey,
      integrationId: integrations.id,
      integrationName: integrations.name,
      credentialId: workflowSteps.credentialId,
    })
    .from(runSteps)
    .innerJoin(runs, eq(runs.id, runSteps.runId))
    .leftJoin(workflowSteps, and(eq(workflowSteps.workflowId, runs.workflowId), eq(workflowSteps.stepKey, runSteps.stepKey)))
    .leftJoin(operations, eq(operations.id, workflowSteps.operationId))
    .leftJoin(integrations, eq(integrations.id, operations.integrationId))
    .where(and(inArray(runSteps.runId, runIds), eq(runSteps.status, "failed")))
    .orderBy(runSteps.runId, desc(runSteps.position));
}

export async function listRuns(workflowId: string, status: string | undefined, page: number, scope: Scope = { all: true }, pageSize = 25) {
  const db = getDb();
  const filter = and(
    eq(runs.workflowId, workflowId),
    runStatuses.includes(status as (typeof runStatuses)[number]) ? eq(runs.status, status as string) : undefined,
    tenantFilter(scope, runs.tenantId),
  );
  const rows = await db
    .select({ ...getTableColumns(runs), ...stepTallies })
    .from(runs)
    .where(filter)
    .orderBy(desc(runs.createdAt))
    .limit(pageSize + 1)
    .offset(page * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function getRun(runId: string) {
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run) return null;
  const steps = await db.select().from(runSteps).where(eq(runSteps.runId, runId)).orderBy(asc(runSteps.position));
  return { run, steps };
}
