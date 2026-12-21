import { eq } from "drizzle-orm";
import { requireApiToken } from "@/lib/api/guard";
import { workflowVisible } from "@/lib/auth/scope";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { insertRunsForWorkflow } from "@/lib/runs/queue";
import { applyInputs, parseInputs } from "@/lib/workflows/io";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const caller = await requireApiToken(request, "run");
  if (caller instanceof Response) return caller;
  const { id } = await context.params;
  const [workflow] = await getDb().select().from(workflows).where(eq(workflows.id, id));
  if (!workflow || !workflowVisible(caller.scope, workflow)) return Response.json({ error: "Unknown workflow" }, { status: 404 });
  // A token tied to one tenant only starts runs for that tenant, never runs with the MSP's own credentials.
  if (caller.token.tenantId && workflow.tenantMode === "none") return Response.json({ error: "This token is tied to a tenant, and this workflow doesn't run per tenant." }, { status: 403 });
  let body: unknown = {};
  const text = await request.text();
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Body must be JSON" }, { status: 400 });
    }
  }
  const applied = applyInputs(parseInputs(workflow.inputs), body);
  if (!applied.ok) return Response.json({ error: applied.error }, { status: 400 });
  if (parseInputs(workflow.inputs).length > 0) body = applied.value;
  const queued = await insertRunsForWorkflow(id, { body }, "api", caller.token.userId ?? undefined, caller.token.tenantId ?? undefined);
  if (queued.length === 0) return Response.json({ error: "No workflow, or no tenants in scope" }, { status: 404 });
  return Response.json({ runs: queued.map((run) => run.id) }, { status: 202 });
}
