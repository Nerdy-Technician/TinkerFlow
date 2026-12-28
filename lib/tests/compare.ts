// Workflow tests replay a saved run against the current draft. Steps that reach outside
// (apps, HTTP, mail, AI, sub-workflows, waits) are pinned to what they returned in the
// saved run, so only the workflow's own logic runs again; then each step's output is compared.

export const recordedKinds = new Set(["action", "http", "ssh", "sql", "email", "notify", "ai", "workflow", "store", "approval", "wait", "respond"]);

export type StepDifference = { stepKey: string; change: "changed" | "missing" | "new" | "unrecorded"; expected?: unknown; actual?: unknown };

export function pinsFor(steps: { key: string; kind: string }[], recorded: Record<string, unknown>): { pins: Record<string, unknown>; unrecorded: string[] } {
  const pins: Record<string, unknown> = {};
  const unrecorded: string[] = [];
  for (const step of steps) {
    if (!recordedKinds.has(step.kind)) continue;
    if (step.key in recorded) pins[step.key] = recorded[step.key];
    else unrecorded.push(step.key);
  }
  return { pins, unrecorded };
}

export function compareOutputs(expected: Record<string, unknown>, actual: Record<string, unknown>, unrecorded: string[] = []): StepDifference[] {
  const differences: StepDifference[] = unrecorded.map((stepKey) => ({ stepKey, change: "unrecorded" as const }));
  for (const [stepKey, value] of Object.entries(expected)) {
    if (!(stepKey in actual)) differences.push({ stepKey, change: "missing", expected: value });
    else if (stable(value) !== stable(actual[stepKey])) differences.push({ stepKey, change: "changed", expected: value, actual: actual[stepKey] });
  }
  for (const [stepKey, value] of Object.entries(actual)) {
    if (!(stepKey in expected) && !unrecorded.includes(stepKey)) differences.push({ stepKey, change: "new", actual: value });
  }
  return differences;
}

// "New" steps don't fail a test on their own: adding a step is a normal change. Changed,
// missing and unrecorded ones do.
export function testPassed(differences: StepDifference[], statusMatches: boolean): boolean {
  return statusMatches && differences.every((difference) => difference.change === "new");
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}
