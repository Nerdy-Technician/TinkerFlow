export function automaticStepKey(operationId: string) {
  return operationId.replace(/[^a-zA-Z0-9_]/g, "") || "action";
}

export function keyIsAutomatic(stepKey: string, operationId: string) {
  const base = automaticStepKey(operationId);
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return stepKey === base || new RegExp(`^${escaped}\\d+$`).test(stepKey);
}

export function uniqueStepKey(base: string, taken: string[]) {
  let key = base;
  let suffix = 2;
  while (taken.includes(key)) {
    key = `${base}${suffix}`;
    suffix += 1;
  }
  return key;
}

// A curated label makes a readable key ("Publish message" → publish_message).
export function actionKeyBase(operation: { operationId: string; label?: string }): string {
  const fromLabel = (operation.label ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  if (!fromLabel) return automaticStepKey(operation.operationId);
  return /^[0-9]/.test(fromLabel) ? `step_${fromLabel}` : fromLabel;
}
