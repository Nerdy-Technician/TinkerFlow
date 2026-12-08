import { and, asc, desc, eq, sql } from "drizzle-orm";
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
};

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
      stepCount: steps.length,
      apps: [...apps.values()],
      lastRun: last ? { id: last.id, status: last.status, createdAt: last.createdAt } : null,
      runCount: counts.find((row) => row.workflowId === workflow.id)?.value ?? 0,
      updatedAt: workflow.updatedAt,
      folder: workflow.folder,
      tags: Array.isArray(workflow.tags) ? workflow.tags.filter((tag): tag is string => typeof tag === "string") : [],
      isTemplate: workflow.isTemplate,
      tenantMode: workflow.tenantMode,
      tenantId: workflow.tenantId,
    };
  });
}

export const runStatuses = ["queued", "running", "succeeded", "failed"] as const;

export async function listRecentRuns(status: string | undefined, page: number, scope: Scope = { all: true }, pageSize = 25) {
  const db = getDb();
  const filter = and(runStatuses.includes(status as (typeof runStatuses)[number]) ? eq(runs.status, status as string) : undefined, tenantFilter(scope, runs.tenantId));
  const rows = await db
    .select({
      id: runs.id,
      status: runs.status,
      error: runs.error,
      createdAt: runs.createdAt,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
      workflowId: workflows.id,
      workflowName: workflows.name,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(filter)
    .orderBy(desc(runs.createdAt))
    .limit(pageSize + 1)
    .offset(page * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function listRuns(workflowId: string, status: string | undefined, page: number, scope: Scope = { all: true }, pageSize = 25) {
  const db = getDb();
  const filter = and(
    eq(runs.workflowId, workflowId),
    runStatuses.includes(status as (typeof runStatuses)[number]) ? eq(runs.status, status as string) : undefined,
    tenantFilter(scope, runs.tenantId),
  );
  const rows = await db
    .select()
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
