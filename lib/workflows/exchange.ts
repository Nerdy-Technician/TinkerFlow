import { asc, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { integrations, operations, workflowEdges, workflowSteps, workflows } from "../db/schema";
import type { Condition } from "../runner/condition";
import { packWorkflows, type PortableWorkflow } from "./portable";
import type { EdgeOutcome, TriggerType } from "./types";

export async function exportedWorkflow(id: string): Promise<PortableWorkflow | null> {
  const all = await exportedWorkflows();
  return all.find((workflow) => workflow.id === id)?.workflow ?? null;
}

export async function exportedBundle(): Promise<string> {
  const rows = await exportedWorkflows();
  return packWorkflows(rows.map((row) => row.workflow));
}

async function exportedWorkflows(): Promise<{ id: string; workflow: PortableWorkflow }[]> {
  const db = getDb();
  const rows = await db.select().from(workflows).orderBy(asc(workflows.name));
  const steps = await db
    .select({
      workflowId: workflowSteps.workflowId,
      position: workflowSteps.position,
      stepKey: workflowSteps.stepKey,
      kind: workflowSteps.kind,
      config: workflowSteps.config,
      retries: workflowSteps.retries,
      timeoutMs: workflowSteps.timeoutMs,
      continueOnError: workflowSteps.continueOnError,
      paginate: workflowSteps.paginate,
      inputTemplate: workflowSteps.inputTemplate,
      posX: workflowSteps.posX,
      posY: workflowSteps.posY,
      app: integrations.name,
      operationId: operations.operationId,
    })
    .from(workflowSteps)
    .leftJoin(operations, eq(workflowSteps.operationId, operations.id))
    .leftJoin(integrations, eq(operations.integrationId, integrations.id))
    .orderBy(asc(workflowSteps.position));
  const edges = await db.select().from(workflowEdges);
  return rows.map((workflow) => ({
    id: workflow.id,
    workflow: {
      name: workflow.name,
      triggerType: workflow.triggerType as TriggerType,
      cron: workflow.cron ?? "",
      folder: workflow.folder,
      tags: Array.isArray(workflow.tags) ? (workflow.tags as string[]) : [],
      isTemplate: workflow.isTemplate,
      maxConcurrent: workflow.maxConcurrent,
      webhookResponse: workflow.webhookResponse,
      pollIntervalSeconds: workflow.pollIntervalSeconds,
      minutesSaved: workflow.minutesSaved,
      steps: steps
        .filter((step) => step.workflowId === workflow.id)
        .map((step) => ({
          stepKey: step.stepKey,
          kind: step.kind,
          app: step.app ?? "",
          operationId: step.operationId ?? "",
          config: (step.config ?? {}) as Record<string, unknown>,
          retries: step.retries,
          timeoutMs: step.timeoutMs,
          continueOnError: step.continueOnError,
          paginate: step.paginate,
          input: (step.inputTemplate ?? {}) as Record<string, unknown>,
          x: step.posX ?? undefined,
          y: step.posY ?? undefined,
        })),
      edges: edges
        .filter((edge) => edge.workflowId === workflow.id)
        .map((edge) => ({
          from: edge.fromKey,
          to: edge.toKey,
          on: edge.onStatus as EdgeOutcome,
          port: edge.port,
          condition: (edge.condition ?? null) as Condition | null,
        })),
    },
  }));
}
