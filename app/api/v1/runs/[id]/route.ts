import { eq } from "drizzle-orm";
import { requireApiToken } from "@/lib/api/guard";
import { scopeAllows } from "@/lib/auth/scope";
import { getDb } from "@/lib/db/client";
import { runSteps, runs } from "@/lib/db/schema";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const caller = await requireApiToken(request, "read");
  if (caller instanceof Response) return caller;
  const { id } = await context.params;
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, id));
  if (!run || !scopeAllows(caller.scope, run.tenantId)) return Response.json({ error: "Unknown run" }, { status: 404 });
  const steps = await db.select({ stepKey: runSteps.stepKey, status: runSteps.status, error: runSteps.error }).from(runSteps).where(eq(runSteps.runId, id));
  return Response.json({ id: run.id, status: run.status, error: run.error, steps });
}
