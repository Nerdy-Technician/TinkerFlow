export function parseWorkerLabels(value: string | undefined): { labels: string[]; any: boolean; central: boolean } {
  const raw = (value ?? "").split(",").map((label) => label.trim()).filter(Boolean);
  return {
    labels: raw.filter((label) => label !== "*"),
    any: raw.includes("*"),
    central: raw.length === 0,
  };
}

export function workflowVisible(workflow: { tenantMode: string; tenantId: string | null }, memberships: string[], admin: boolean): boolean {
  if (admin || memberships.length === 0) return true;
  if (workflow.tenantMode !== "one") return true;
  return Boolean(workflow.tenantId && memberships.includes(workflow.tenantId));
}
