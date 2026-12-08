"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, scopeAllows } from "../auth/scope";
import { sessionUser } from "../auth/session";
import { getDb } from "../db/client";
import { canDecide } from "../runs/approve";
import { getSettings } from "../settings/store";
import { approvals, runSteps, runs } from "../db/schema";

export async function decideApproval(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const status = formData.get("decision") === "rejected" ? "rejected" : "approved";
  const db = getDb();
  const [row] = await db.select().from(approvals).where(eq(approvals.token, token));
  if (!row || row.status !== "pending") redirect(`/a/${token}`);
  const [run] = await db.select().from(runs).where(eq(runs.id, row.runId));
  const approver = await sessionUser();
  const refused = canDecide({
    needSignIn: (await getSettings()).approvalsNeedSignIn,
    approver: approver?.email ?? null,
    startedBy: run?.startedBy ?? "",
    inScope: approver ? scopeAllows(await getScope(approver), run?.tenantId) : true,
  });
  if (refused) redirect(`/a/${token}?error=${encodeURIComponent(refused)}`);
  await db.update(approvals).set({ status, decidedAt: new Date() }).where(eq(approvals.id, row.id));
  const prior = await db.select().from(runSteps).where(eq(runSteps.runId, row.runId));
  const seed: Record<string, { json: unknown }> = {};
  for (const step of prior) {
    if (step.stepKey === row.stepKey || step.status !== "succeeded") continue;
    seed[step.stepKey] = { json: step.output ?? null };
  }
  await db.delete(runSteps).where(and(eq(runSteps.runId, row.runId), eq(runSteps.stepKey, row.stepKey)));
  await db.update(runs).set({ status: "queued", startStep: row.stepKey, seed, finishedAt: null, error: null }).where(eq(runs.id, row.runId));
  await recordAudit(approver?.email ?? "link", "approval.decided", row.runId, { stepKey: row.stepKey, status });
  redirect(`/a/${token}?notice=${status}`);
}
