import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { approvals, runSteps, runs } from "../db/schema";

// Records a decision and queues the run to carry on from the approval step, with the
// earlier steps' results seeded so they don't run again.
export async function applyDecision(row: { id: string; runId: string; stepKey: string }, status: "approved" | "rejected", decidedBy: string): Promise<boolean> {
  const db = getDb();
  const updated = await db
    .update(approvals)
    .set({ status, decidedAt: new Date(), decidedBy })
    .where(and(eq(approvals.id, row.id), eq(approvals.status, "pending")))
    .returning({ id: approvals.id });
  // Someone else decided it a moment earlier.
  if (updated.length === 0) return false;
  const prior = await db.select().from(runSteps).where(eq(runSteps.runId, row.runId));
  const seed: Record<string, { json: unknown }> = {};
  for (const step of prior) {
    if (step.stepKey === row.stepKey || step.status !== "succeeded") continue;
    seed[step.stepKey] = { json: step.output ?? null };
  }
  await db.delete(runSteps).where(and(eq(runSteps.runId, row.runId), eq(runSteps.stepKey, row.stepKey)));
  await db.update(runs).set({ status: "queued", startStep: row.stepKey, seed, finishedAt: null, error: null }).where(eq(runs.id, row.runId));
  return true;
}
