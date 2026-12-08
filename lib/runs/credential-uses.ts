export function credentialUses(steps: { key: string; credentialId: string | null }[]): { credentialId: string; stepKey: string }[] {
  const seen = new Map<string, string>();
  for (const step of steps) {
    if (step.credentialId && !seen.has(step.credentialId)) seen.set(step.credentialId, step.key);
  }
  return [...seen].map(([credentialId, stepKey]) => ({ credentialId, stepKey }));
}
