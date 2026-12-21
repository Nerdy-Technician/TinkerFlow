import { evaluateExpression, type ExpressionScope } from "./expression";

export type TemplateContext = {
  trigger?: { body?: unknown };
  steps?: Record<string, { json?: unknown; status?: number }>;
  vars?: Record<string, unknown>;
  item?: unknown;
};

const PLACEHOLDER = /\{\{\s*([^}]+?)\s*\}\}/g;

// A placeholder that is the whole string keeps its value's type; inside text it becomes text,
// with objects and lists written as JSON.
function renderString(value: string, context: TemplateContext): unknown {
  const exact = value.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
  if (exact?.[1]) {
    const result = evaluateExpression(exact[1], context as ExpressionScope);
    return result.found ? (result.value ?? null) : null;
  }
  return value.replace(PLACEHOLDER, (_match, expression: string) => {
    const result = evaluateExpression(expression, context as ExpressionScope);
    if (!result.found || result.value == null) return "";
    return typeof result.value === "string" ? result.value : typeof result.value === "object" ? JSON.stringify(result.value) : String(result.value);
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
