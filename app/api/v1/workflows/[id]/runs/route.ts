import { requireApiToken } from "@/lib/api/guard";
import { insertRunsForWorkflow } from "@/lib/runs/queue";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = await requireApiToken(request);
  if (!token) return Response.json({ error: "Send Authorization: Bearer tf_…" }, { status: 401 });
  const { id } = await context.params;
  let body: unknown = {};
  const text = await request.text();
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Body must be JSON" }, { status: 400 });
    }
  }
  const queued = await insertRunsForWorkflow(id, { body }, "api", token.userId ?? undefined);
  if (queued.length === 0) return Response.json({ error: "No workflow, or no tenants in scope" }, { status: 404 });
  return Response.json({ runs: queued.map((run) => run.id) }, { status: 202 });
}
