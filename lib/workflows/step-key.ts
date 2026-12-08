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
