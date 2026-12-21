"use server";

import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, scopeAllows, tenantFilter, workflowVisible } from "../auth/scope";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { runSteps, runs, workflowTests, workflows } from "../db/schema";
import { replayTest } from "../tests/replay";

async function visibleWorkflow(workflowId: string, actor: Awaited<ReturnType<typeof requireRole>>) {
  const [workflow] = await getDb().select().from(workflows).where(eq(workflows.id, workflowId));
  if (!workflow || !workflowVisible(await getScope(actor), workflow)) redirect("/workflows");
  return workflow;
}

// Keeps a finished run's input and every step's output as a test case.
export async function saveRunAsTest(workflowId: string, runId: string) {
  const actor = await requireRole("editor");
  await visibleWorkflow(workflowId, actor);
  const db = getDb();
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!run || run.workflowId !== workflowId || !scopeAllows(await getScope(actor), run.tenantId)) redirect(`/workflows/${workflowId}/runs`);
  if (run.status !== "succeeded" && run.status !== "failed") redirect(`/workflows/${workflowId}/runs/${runId}?error=${encodeURIComponent("Save a finished run as a test.")}`);
  const steps = await db.select().from(runSteps).where(eq(runSteps.runId, runId)).orderBy(asc(runSteps.position));
  const recorded: Record<string, unknown> = {};
  for (const step of steps) if (step.status === "succeeded") recorded[step.stepKey] = step.output ?? null;
  const [test] = await db
    .insert(workflowTests)
    .values({ workflowId, tenantId: run.tenantId, name: `Run ${runId.slice(0, 8)}, ${run.createdAt.toISOString().slice(0, 10)}`, triggerPayload: run.triggerPayload ?? {}, recorded, expectedStatus: run.status })
    .returning();
  await recordAudit(actor.email, "test.created", workflowId, { testId: test?.id, runId });
  redirect(`/workflows/${workflowId}/tests?notice=${encodeURIComponent("Saved as a test. Run it after you change the workflow.")}`);
}

export async function runWorkflowTests(workflowId: string, testId?: string) {
  const actor = await requireRole("operator");
  await visibleWorkflow(workflowId, actor);
  const db = getDb();
  const tests = await db.select().from(workflowTests).where(and(eq(workflowTests.workflowId, workflowId), tenantFilter(await getScope(actor), workflowTests.tenantId)));
  const chosen = testId ? tests.filter((test) => test.id === testId) : tests;
  let passed = 0;
  for (const test of chosen) {
    let result;
    try {
      result = await replayTest(test);
    } catch (error) {
      result = { passed: false, status: "failed", expectedStatus: test.expectedStatus, error: error instanceof Error ? error.message : "Replay failed", differences: [] };
    }
    if (result.passed) passed += 1;
    await db.update(workflowTests).set({ lastRunAt: new Date(), lastPassed: result.passed, lastResult: result }).where(eq(workflowTests.id, test.id));
  }
  redirect(`/workflows/${workflowId}/tests?notice=${encodeURIComponent(`${passed} of ${chosen.length} ${chosen.length === 1 ? "test" : "tests"} passed.`)}`);
}

export async function renameTest(workflowId: string, testId: string, formData: FormData) {
  const actor = await requireRole("editor");
  await visibleWorkflow(workflowId, actor);
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  if (name) await getDb().update(workflowTests).set({ name }).where(and(eq(workflowTests.id, testId), eq(workflowTests.workflowId, workflowId), tenantFilter(await getScope(actor), workflowTests.tenantId)));
  redirect(`/workflows/${workflowId}/tests`);
}

export async function deleteTest(workflowId: string, testId: string) {
  const actor = await requireRole("editor");
  await visibleWorkflow(workflowId, actor);
  await getDb().delete(workflowTests).where(and(eq(workflowTests.id, testId), eq(workflowTests.workflowId, workflowId), tenantFilter(await getScope(actor), workflowTests.tenantId)));
  redirect(`/workflows/${workflowId}/tests?notice=Test deleted`);
}
