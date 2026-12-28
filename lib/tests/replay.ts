import { asc, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { workflowEdges, workflowSteps } from "../db/schema";
import { executeRun, type RunStep } from "../runner/execute";
import { loadRunVariables } from "../variables/store";
import { compareOutputs, pinsFor, testPassed, type StepDifference } from "./compare";

export type ReplayResult = { passed: boolean; status: string; expectedStatus: string; error: string | null; differences: StepDifference[] };

const noNetwork: typeof fetch = async () => {
  throw new Error("Tests don't call out. This step has no recorded result to replay.");
};

// Runs the workflow's current draft against a saved run, with outside calls pinned.
export async function replayTest(test: { workflowId: string; triggerPayload: unknown; recorded: unknown; expectedStatus: string }): Promise<ReplayResult> {
  const db = getDb();
  const rows = await db.select().from(workflowSteps).where(eq(workflowSteps.workflowId, test.workflowId)).orderBy(asc(workflowSteps.position));
  const edgeRows = await db.select().from(workflowEdges).where(eq(workflowEdges.workflowId, test.workflowId));
  const recorded = (test.recorded ?? {}) as Record<string, unknown>;
  const { pins, unrecorded } = pinsFor(rows.map((row) => ({ key: row.stepKey, kind: row.kind })), recorded);
  const steps: RunStep[] = rows.map((row) => ({
    key: row.stepKey,
    kind: row.kind,
    method: "",
    path: "",
    inputTemplate: row.inputTemplate,
    config: (row.config ?? {}) as Record<string, unknown>,
    continueOnError: row.continueOnError,
    retries: 0,
    timeoutMs: row.timeoutMs,
    integration: null,
    ...(row.stepKey in pins ? { pinned: pins[row.stepKey] } : {}),
  }));
  const { vars } = await loadRunVariables();
  const result = await executeRun({
    trigger: (test.triggerPayload ?? {}) as { body?: unknown },
    steps,
    edges: edgeRows.map((edge) => ({ from: edge.fromKey, to: edge.toKey, on: edge.onStatus as "success" | "failure" | "always", port: edge.port, condition: edge.condition as never })),
    fetch: noNetwork,
    vars,
  });
  const actual: Record<string, unknown> = {};
  for (const step of result.steps) if (step.status === "succeeded") actual[step.key] = step.json ?? null;
  const differences = compareOutputs(recorded, actual, unrecorded);
  return { passed: testPassed(differences, result.status === test.expectedStatus), status: result.status, expectedStatus: test.expectedStatus, error: result.error, differences };
}
