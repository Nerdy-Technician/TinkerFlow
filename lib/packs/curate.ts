import type { PackAction } from "../store/catalog";

export type Curation = { label: string; description: string; featured: boolean };

export function curateOperations<T extends { operationId: string }>(operations: T[], actions?: Record<string, PackAction>): (T & Curation)[] {
  return operations.map((operation) => {
    const action = actions?.[operation.operationId];
    return { ...operation, label: action?.label ?? "", description: action?.description ?? "", featured: action?.featured === true };
  });
}

// Curated ids the spec doesn't have. They're skipped at install, and a pack test flags them.
export function unknownActions(actions: Record<string, PackAction> | undefined, operationIds: string[]): string[] {
  const known = new Set(operationIds);
  return Object.keys(actions ?? {}).filter((id) => !known.has(id));
}

// When a spec is replaced, the pack's own curation wins; anything else people or AI wrote stays.
export function mergeCuration(existing: Curation, action: PackAction | undefined): Curation {
  if (!action) return existing;
  return { label: action.label, description: action.description ?? existing.description, featured: action.featured === true };
}
