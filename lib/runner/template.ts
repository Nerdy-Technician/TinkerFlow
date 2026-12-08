export type TemplateContext = {
  trigger?: { body?: unknown };
  steps?: Record<string, { json?: unknown; status?: number }>;
  vars?: Record<string, unknown>;
  item?: unknown;
};

const PLACEHOLDER = /\{\{\s*([^}]+?)\s*\}\}/g;

function lookup(path: string, context: TemplateContext): { found: boolean; value: unknown } {
  let current: unknown = context;
  for (const part of path.trim().split(".")) {
    if (current == null || typeof current !== "object" || !(part in current)) {
      return { found: false, value: undefined };
    }
    current = (current as Record<string, unknown>)[part];
  }
  return { found: true, value: current };
}

function renderString(value: string, context: TemplateContext): unknown {
  const exact = value.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
  if (exact?.[1]) {
    const result = lookup(exact[1], context);
    return result.found ? result.value : null;
  }
  return value.replace(PLACEHOLDER, (_match, path: string) => {
    const result = lookup(path, context);
    if (!result.found || result.value == null) return "";
    return typeof result.value === "string" ? result.value : String(result.value);
  });
}

export function renderTemplate(value: unknown, context: TemplateContext): unknown {
  if (typeof value === "string") return renderString(value, context);
  if (Array.isArray(value)) return value.map((item) => renderTemplate(item, context));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, renderTemplate(item, context)]),
    );
  }
  return value;
}
