import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { requireApiToken } from "@/lib/api/guard";
import { getDb } from "@/lib/db/client";
import { integrations, operations, workflowEdges, workflowSteps, workflows } from "@/lib/db/schema";
import { validateEdges } from "@/lib/workflows/graph";
import { readPortableFile, resolveSteps } from "@/lib/workflows/portable";

export async function POST(request: Request) {
  const caller = await requireApiToken(request, "admin");
  if (caller instanceof Response) return caller;
  if (!caller.scope.all) return Response.json({ error: "Tokens limited to tenants can't import workflows." }, { status: 403 });
  let portable;
  try {
    portable = readPortableFile(await request.text());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not read that file" }, { status: 400 });
  }
  const db = getDb();
  const catalog = await db
    .select({ id: operations.id, app: integrations.name, operationId: operations.operationId })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id));
  try {
    const ids: string[] = [];
    await db.transaction(async (tx) => {
      for (const workflow of portable) {
        const resolved = resolveSteps(workflow.steps, catalog);
        const keys = new Set(resolved.map((step) => step.step.stepKey));
        const edgeError = validateEdges(workflow.edges, keys);
        if (edgeError) throw new Error(`${workflow.name}: ${edgeError}`);
        const id = crypto.randomUUID();
        ids.push(id);
        await tx.insert(workflows).values({
          id,
          name: workflow.name,
          triggerType: workflow.triggerType,
          cron: workflow.triggerType === "cron" ? workflow.cron : null,
          folder: workflow.folder ?? "",
          tags: workflow.tags ?? [],
          isTemplate: workflow.isTemplate === true,
          maxConcurrent: workflow.maxConcurrent ?? 0,
          webhookResponse: workflow.webhookResponse === "step" ? "step" : "immediate",
          pollIntervalSeconds: workflow.pollIntervalSeconds ?? 300,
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
      }
    });
    return Response.json({ imported: ids }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not import that file" }, { status: 400 });
  }
}
