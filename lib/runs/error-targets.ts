// The workflow's own error workflow runs first, then every "When a workflow fails" listener. Each runs once, and never for itself.
export function errorTargets(failedId: string, chosen: string | null, listeners: string[]): string[] {
  return [...new Set([chosen, ...listeners].filter((id): id is string => Boolean(id) && id !== failedId))];
}
