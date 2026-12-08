import type { ParsedOperation } from "./parse";

export type ExistingOperation = { id: string; operationId: string; inUse: boolean };

export type SyncPlan = {
  update: { id: string; operation: ParsedOperation }[];
  insert: ParsedOperation[];
  remove: string[];
  kept: string[];
};

export function planSpecSync(existing: ExistingOperation[], incoming: ParsedOperation[]): SyncPlan {
  const byOperationId = new Map(existing.map((operation) => [operation.operationId, operation]));
  const seen = new Set<string>();
  const plan: SyncPlan = { update: [], insert: [], remove: [], kept: [] };

  for (const operation of incoming) {
    const match = byOperationId.get(operation.operationId);
    if (match && !seen.has(match.id)) {
      plan.update.push({ id: match.id, operation });
      seen.add(match.id);
    } else {
      plan.insert.push(operation);
    }
  }
  for (const operation of existing) {
    if (seen.has(operation.id)) continue;
    if (operation.inUse) plan.kept.push(operation.operationId);
    else plan.remove.push(operation.id);
  }
  return plan;
}
