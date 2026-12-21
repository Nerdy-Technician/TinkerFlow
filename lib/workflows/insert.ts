import { randomBytes } from "node:crypto";
import type { getDb } from "../db/client";
import { workflowEdges, workflowSteps, workflows } from "../db/schema";
import { validateEdges } from "./graph";
import { resolveSteps, type OperationRef, type PortableWorkflow } from "./portable";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

// Writes one portable workflow (from an import file or a bundle) with its steps and links.
export async function insertPortableWorkflow(tx: Tx, workflow: PortableWorkflow, catalog: OperationRef[], extra: { folder?: string; tags?: string[] } = {}): Promise<string> {
  const resolved = resolveSteps(workflow.steps, catalog);
  const keys = new Set(resolved.map((step) => step.step.stepKey));
  const edgeError = validateEdges(workflow.edges, keys);
  if (edgeError) throw new Error(`${workflow.name}: ${edgeError}`);
  const id = crypto.randomUUID();
  await tx.insert(workflows).values({
    id,
    name: workflow.name,
    triggerType: workflow.triggerType,
    cron: workflow.triggerType === "cron" ? workflow.cron : null,
    folder: extra.folder ?? workflow.folder ?? "",
    tags: [...new Set([...(workflow.tags ?? []), ...(extra.tags ?? [])])],
    isTemplate: workflow.isTemplate === true,
    maxConcurrent: workflow.maxConcurrent ?? 0,
    webhookResponse: workflow.webhookResponse === "step" ? "step" : "immediate",
    pollIntervalSeconds: workflow.pollIntervalSeconds ?? 300,
    minutesSaved: Math.min(10080, Math.max(0, Math.trunc(workflow.minutesSaved ?? 0))),
    formFields: workflow.formFields ?? [],
    formOptions: workflow.formOptions ?? {},
    webhookToken: randomBytes(24).toString("base64url"),
  });
  if (resolved.length > 0) {
    await tx.insert(workflowSteps).values(
      resolved.map((step, position) => ({
        workflowId: id,
        position,
        stepKey: step.step.stepKey,
        kind: step.step.kind ?? "action",
        operationId: step.operationId,
        config: step.step.config ?? {},
        retries: step.step.retries ?? 0,
        timeoutMs: step.step.timeoutMs ?? 30000,
        continueOnError: step.step.continueOnError === true,
        paginate: step.step.paginate === true,
        inputTemplate: step.step.input,
        posX: step.step.x ?? null,
        posY: step.step.y ?? null,
      })),
    );
  }
  if (workflow.edges.length > 0) {
    await tx.insert(workflowEdges).values(
      workflow.edges.map((edge) => ({
        workflowId: id,
        fromKey: edge.from,
        toKey: edge.to,
        onStatus: edge.on,
        port: edge.port ?? "",
        condition: edge.condition?.left?.trim() ? edge.condition : null,
      })),
    );
  }
  return id;
}
