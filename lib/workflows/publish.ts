// Comparing a workflow's draft with what's published. Canvas positions and row ids don't count as changes.

export type PublishedStep = Record<string, unknown> & { stepKey: string };
export type PublishedEdge = Record<string, unknown> & { fromKey: string; toKey: string };

const layoutOnly = new Set(["id", "workflowId", "position", "posX", "posY"]);

export function publishableStep(row: Record<string, unknown>): PublishedStep {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !layoutOnly.has(key))) as PublishedStep;
}

export function publishableEdge(row: Record<string, unknown>): PublishedEdge {
  return Object.fromEntries(Object.entries(row).filter(([key]) => key !== "id" && key !== "workflowId")) as PublishedEdge;
}

export type DraftChanges = { added: string[]; removed: string[]; changed: string[]; links: number };

export function draftChanges(published: { steps: PublishedStep[]; edges: PublishedEdge[] }, draft: { steps: PublishedStep[]; edges: PublishedEdge[] }): DraftChanges {
  const before = new Map(published.steps.map((step) => [step.stepKey, stable(publishableStep(step))]));
  const after = new Map(draft.steps.map((step) => [step.stepKey, stable(publishableStep(step))]));
  const edgeSet = (edges: PublishedEdge[]) => new Set(edges.map((edge) => stable(publishableEdge(edge))));
  const edgesBefore = edgeSet(published.edges);
  const edgesAfter = edgeSet(draft.edges);
  return {
    added: [...after.keys()].filter((key) => !before.has(key)),
    removed: [...before.keys()].filter((key) => !after.has(key)),
    changed: [...after.keys()].filter((key) => before.has(key) && before.get(key) !== after.get(key)),
    links: [...edgesAfter].filter((edge) => !edgesBefore.has(edge)).length + [...edgesBefore].filter((edge) => !edgesAfter.has(edge)).length,
  };
}

export function hasChanges(changes: DraftChanges): boolean {
  return changes.added.length + changes.removed.length + changes.changed.length + changes.links > 0;
}

// JSON with sorted keys, so two rows with the same values compare equal.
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
