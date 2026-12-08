import { renderTemplate, type TemplateContext } from "./template";

export const conditionOperators = ["equals", "not_equals", "contains", "exists", "not_exists", "gt", "lt"] as const;
export type ConditionOperator = (typeof conditionOperators)[number];
export type Condition = { left: string; op: ConditionOperator; right?: string };

export function evaluateCondition(condition: Condition | null | undefined, context: TemplateContext): boolean {
  if (!condition || !condition.left?.trim()) return true;
  const left = renderTemplate(condition.left, context);
  const right = renderTemplate(condition.right ?? "", context);
  switch (condition.op) {
    case "exists":
      return left !== null && left !== undefined && left !== "";
    case "not_exists":
      return left === null || left === undefined || left === "";
    case "equals":
      return text(left) === text(right);
    case "not_equals":
      return text(left) !== text(right);
    case "contains":
      return Array.isArray(left) ? left.some((item) => text(item) === text(right)) : text(left).includes(text(right));
    case "gt":
      return Number(left) > Number(right);
    case "lt":
      return Number(left) < Number(right);
    default:
      return false;
  }
}

function text(value: unknown) {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}
