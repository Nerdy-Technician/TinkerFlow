"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, scopeAllows } from "../auth/scope";
import { sessionUser } from "../auth/session";
import { getDb } from "../db/client";
import { canDecide } from "../runs/approve";
import { getSettings } from "../settings/store";
import { approvals, runs, workflowSteps } from "../db/schema";
import { mayDecideTask } from "../tasks/queries";
import { applyDecision } from "../runs/decide";
import { currentUser } from "../auth/session";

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
  const applied = await applyDecision(row, status, approver?.email ?? "link");
  if (!applied) redirect(`/a/${token}`);
  await recordAudit(approver?.email ?? "link", "approval.decided", row.runId, { stepKey: row.stepKey, status });
  redirect(`/a/${token}?notice=${status}`);
}

// Deciding from the tasks inbox: always signed in, same rules as the emailed link.
export async function decideTask(approvalId: string, formData: FormData) {
  const user = await currentUser();
  const status = formData.get("decision") === "rejected" ? "rejected" : "approved";
  const db = getDb();
  const [row] = await db.select().from(approvals).where(eq(approvals.id, approvalId));
  if (!row || row.status !== "pending") redirect("/tasks?notice=Already decided");
  const [run] = await db.select().from(runs).where(eq(runs.id, row.runId));
  if (!run || run.status !== "waiting") redirect("/tasks?notice=That run is no longer waiting");
  const [step] = await db.select({ config: workflowSteps.config }).from(workflowSteps).where(and(eq(workflowSteps.workflowId, run.workflowId), eq(workflowSteps.stepKey, row.stepKey)));
  if (!mayDecideTask(user, step?.config)) redirect(`/tasks?error=${encodeURIComponent("Only the people this approval names, or an operator, can decide it here.")}`);
  const refused = canDecide({
    needSignIn: true,
    approver: user.email,
    startedBy: run?.startedBy ?? "",
    inScope: scopeAllows(await getScope(user), run?.tenantId),
  });
  if (refused) redirect(`/tasks?error=${encodeURIComponent(refused)}`);
  const applied = await applyDecision(row, status, user.email);
  if (!applied) redirect("/tasks?notice=Someone decided it first");
  await recordAudit(user.email, "approval.decided", row.runId, { stepKey: row.stepKey, status, from: "inbox" });
  redirect(`/tasks?notice=${encodeURIComponent(status === "approved" ? "Approved. The run carries on." : "Rejected. The run follows its rejected path.")}`);
}
