"use server";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getScope, tenantFilter } from "../auth/scope";
import { currentUser } from "../auth/session";
import { getDb } from "../db/client";
import { runSteps, runs } from "../db/schema";

const MAX_PREVIEW = 20_000;

export type DebugStep = { stepKey: string; status: string; error: string | null; durationMs: number | null; request: unknown; output: string };
export type DebugRun = { id: string; status: string; createdAt: string; error: string | null; source: string; steps: DebugStep[] };

function preview(value: unknown): string {
  if (value == null) return "";
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return text.length > MAX_PREVIEW ? `${text.slice(0, MAX_PREVIEW)}\n… cut at 20KB` : text;
}

// Recent runs of one workflow with each step's outcome, for painting the canvas in Debug mode.
export async function loadDebugRuns(workflowId: string): Promise<DebugRun[]> {
  const user = await currentUser();
  const scope = await getScope(user);
  const db = getDb();
  const rows = await db
    .select()
    .from(runs)
    .where(and(eq(runs.workflowId, workflowId), tenantFilter(scope, runs.tenantId)))
    .orderBy(desc(runs.createdAt))
    .limit(25);
  if (rows.length === 0) return [];
  const stepRows = await db
    .select()
    .from(runSteps)
    .where(inArray(runSteps.runId, rows.map((row) => row.id)))
    .orderBy(asc(runSteps.position));
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    error: row.error,
    source: row.source,
    steps: stepRows
      .filter((step) => step.runId === row.id)
      .map((step) => ({
        stepKey: step.stepKey,
        status: step.status,
        error: step.error,
        durationMs: step.durationMs,
        request: step.requestRedacted,
        output: preview(step.output ?? step.responseBody),
      })),
  }));
}
