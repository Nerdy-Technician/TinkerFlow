import { expressionFilters } from "../runner/expression";

// Every path in the sample data, a few levels deep, for autocomplete. Lists show their first item.
export function samplePaths(scope: Record<string, unknown>, maxDepth = 5, limit = 300): string[] {
  const paths: string[] = [];
  const walk = (value: unknown, path: string, depth: number) => {
    if (paths.length >= limit) return;
    if (path) paths.push(path);
    if (depth >= maxDepth || value == null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      if (value.length > 0) walk(value[0], `${path}.0`, depth + 1);
      return;
    }
    for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key, depth + 1);
  };
  walk(scope, "", 0);
  return paths;
}

export type Suggestion = { label: string; detail: string; insert: string; from: number };

// What to offer at the cursor: filters after a |, paths otherwise. `from` is where the replaced text starts.
export function suggestAt(text: string, cursor: number, paths: string[]): Suggestion[] {
  const before = text.slice(0, cursor);
  const open = before.lastIndexOf("{{");
  if (open < 0 || before.lastIndexOf("}}") > open) return [];
  const inside = before.slice(open + 2);
  const pipe = inside.lastIndexOf("|");
  if (pipe >= 0) {
    const partial = inside.slice(pipe + 1).trimStart();
    if (/[(\s]/.test(partial)) return [];
    const from = cursor - partial.length;
    return expressionFilters
      .filter((filter) => filter.name.startsWith(partial.toLowerCase()))
      .slice(0, 12)
      .map((filter) => ({ label: filter.name, detail: filter.describe, insert: filter.example.replace(/^\|\s*/, ""), from }));
  }
  const partial = inside.trimStart();
  if (/\s/.test(partial)) return [];
  const from = cursor - partial.length;
  const needle = partial.toLowerCase();
  return paths
    .filter((path) => path.toLowerCase().startsWith(needle) && path !== partial)
    .sort((a, b) => a.split(".").length - b.split(".").length || a.localeCompare(b))
    .slice(0, 12)
    .map((path) => ({ label: path, detail: "", insert: path, from }));
}
