"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "../db/client";
import { approvals, runSteps, runs } from "../db/schema";

export async function decideApproval(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const status = formData.get("decision") === "rejected" ? "rejected" : "approved";
  const db = getDb();
  const [row] = await db.select().from(approvals).where(eq(approvals.token, token));
  if (!row || row.status !== "pending") redirect(`/a/${token}`);
  await db.update(approvals).set({ status, decidedAt: new Date() }).where(eq(approvals.id, row.id));
  const prior = await db.select().from(runSteps).where(eq(runSteps.runId, row.runId));
  const seed: Record<string, { json: unknown }> = {};
  for (const step of prior) {
    if (step.stepKey === row.stepKey || step.status !== "succeeded") continue;
    seed[step.stepKey] = { json: step.output ?? null };
  }
  await db.delete(runSteps).where(and(eq(runSteps.runId, row.runId), eq(runSteps.stepKey, row.stepKey)));
  await db.update(runs).set({ status: "queued", startStep: row.stepKey, seed, finishedAt: null, error: null }).where(eq(runs.id, row.runId));
  redirect(`/a/${token}?notice=${status}`);
}
