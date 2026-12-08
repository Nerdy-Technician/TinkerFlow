import { eq } from "drizzle-orm";
import { requireApiToken } from "@/lib/api/guard";
import { getDb } from "@/lib/db/client";
import { runSteps, runs } from "@/lib/db/schema";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = await requireApiToken(request);
  if (!token) return Response.json({ error: "Send Authorization: Bearer tf_…" }, { status: 401 });
  const { id } = await context.params;
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, id));
  if (!run) return Response.json({ error: "Unknown run" }, { status: 404 });
  const steps = await db.select({ stepKey: runSteps.stepKey, status: runSteps.status, error: runSteps.error }).from(runSteps).where(eq(runSteps.runId, id));
  return Response.json({ id: run.id, status: run.status, error: run.error, steps });
}
