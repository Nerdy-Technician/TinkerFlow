export function sampleExpressions(pins: Record<string, unknown>): string[] {
  const expressions: string[] = [];
  for (const [key, value] of Object.entries(pins)) {
    expressions.push(`{{steps.${key}.json}}`);
    walk(value, `{{steps.${key}.json`, expressions, 3);
  }
  return expressions.slice(0, 48);
}

function walk(value: unknown, prefix: string, into: string[], depth: number) {
  if (depth === 0 || !value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    into.push(`${prefix}.0}}`);
    walk(value[0], `${prefix}.0`, into, depth - 1);
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    into.push(`${prefix}.${key}}}`);
    walk(child, `${prefix}.${key}`, into, depth - 1);
  }
}
