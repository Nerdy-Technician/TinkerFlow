// Which workflows use a credential. A step uses the app's own credential unless it names another one;
// built-in steps (email, notify, approval) name theirs in config, and the IMAP trigger names one on the workflow.
export type UsageStep = { workflowId: string; integrationId: string | null; credentialId: string | null; config: unknown };
export type UsageWorkflow = { id: string; imapCredentialId: string | null };

export function credentialKey(kind: "app" | "extra", id: string) {
  return `${kind}:${id}`;
}

export function credentialUsage(steps: UsageStep[], workflows: UsageWorkflow[]): Map<string, Set<string>> {
  const usage = new Map<string, Set<string>>();
  const add = (key: string, workflowId: string) => {
    const set = usage.get(key) ?? new Set<string>();
    set.add(workflowId);
    usage.set(key, set);
  };
  for (const step of steps) {
    const named = typeof (step.config as { credentialId?: unknown } | null)?.credentialId === "string" ? String((step.config as { credentialId: string }).credentialId) : "";
    if (step.credentialId) add(credentialKey("extra", step.credentialId), step.workflowId);
    else if (step.integrationId) add(credentialKey("app", step.integrationId), step.workflowId);
    if (named) add(credentialKey("extra", named), step.workflowId);
  }
  for (const workflow of workflows) {
    if (workflow.imapCredentialId) add(credentialKey("extra", workflow.imapCredentialId), workflow.id);
  }
  return usage;
}
