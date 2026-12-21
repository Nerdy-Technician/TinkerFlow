import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { tenantFilter, type Scope } from "../auth/scope";
import { getDb } from "../db/client";
import { approvals, runs, tenants, workflowSteps, workflows } from "../db/schema";

// Approvals waiting on a person, newest first, limited to what the viewer may see.
export async function pendingTasks(scope: Scope) {
  return getDb()
    .select({
      id: approvals.id,
      stepKey: approvals.stepKey,
      createdAt: approvals.createdAt,
      runId: runs.id,
      startedBy: runs.startedBy,
      triggerPayload: runs.triggerPayload,
      workflowId: workflows.id,
      workflowName: workflows.name,
      tenantName: tenants.name,
      config: workflowSteps.config,
    })
    .from(approvals)
    .innerJoin(runs, eq(approvals.runId, runs.id))
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .leftJoin(tenants, eq(runs.tenantId, tenants.id))
    .leftJoin(workflowSteps, and(eq(workflowSteps.workflowId, workflows.id), eq(workflowSteps.stepKey, approvals.stepKey)))
    .where(and(eq(approvals.status, "pending"), eq(runs.status, "waiting"), tenantFilter(scope, runs.tenantId)))
    .orderBy(desc(approvals.createdAt))
    .limit(200);
}

export async function recentDecisions(scope: Scope, limit = 15) {
  return getDb()
    .select({ id: approvals.id, status: approvals.status, decidedAt: approvals.decidedAt, decidedBy: approvals.decidedBy, stepKey: approvals.stepKey, runId: runs.id, workflowId: workflows.id, workflowName: workflows.name })
    .from(approvals)
    .innerJoin(runs, eq(approvals.runId, runs.id))
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(and(inArray(approvals.status, ["approved", "rejected"]), tenantFilter(scope, runs.tenantId)))
    .orderBy(desc(approvals.decidedAt))
    .limit(limit);
}

export async function countPendingTasks(scope: Scope): Promise<number> {
  const [row] = await getDb()
    .select({ value: sql<number>`count(*)::int` })
    .from(approvals)
    .innerJoin(runs, eq(approvals.runId, runs.id))
    .where(and(eq(approvals.status, "pending"), eq(runs.status, "waiting"), tenantFilter(scope, runs.tenantId)));
  return row?.value ?? 0;
}

// Whether an approval step names this person: its "to" can list several addresses.
export function assignedTo(config: unknown, email: string): boolean {
  const to = config && typeof config === "object" ? String((config as { to?: unknown }).to ?? "") : "";
  return to
    .split(/[,;\s]+/)
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}
