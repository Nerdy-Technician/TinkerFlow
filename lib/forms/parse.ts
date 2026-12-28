import type { FormField, FormFieldRules } from "../workflows/types";

const textTypes = new Set(["text", "textarea", "email", "password", "url", "tel"]);

export function fieldRules(field: FormField): FormFieldRules {
  const raw = field.validate ?? {};
  const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
  return {
    minLength: num(raw.minLength),
    maxLength: num(raw.maxLength),
    min: num(raw.min),
    max: num(raw.max),
    pattern: typeof raw.pattern === "string" ? raw.pattern.slice(0, 200) : undefined,
  };
}

export function fieldProblem(field: FormField, value: string): string | null {
  if (field.type === "heading") return null;
  const label = field.label || field.key || "This field";
  const text = value.trim();
  if (field.required && !text) return `${label} is required`;
  if (!text) return null;
  const rules = fieldRules(field);
  if (field.type === "number") {
    const amount = Number(text);
    if (!Number.isFinite(amount)) return `${label} must be a number`;
    if (rules.min != null && amount < rules.min) return `${label} must be at least ${rules.min}`;
    if (rules.max != null && amount > rules.max) return `${label} must be at most ${rules.max}`;
  }
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `${label} must be an email address`;
  if (field.type === "url" && !/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(text)) return `${label} must be a web address starting with http:// or https://`;
  if (field.type === "tel" && !/^\+?[\d\s().-]{5,20}$/.test(text)) return `${label} must be a phone number`;
  if (field.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) return `${label} must be a time like 14:30`;
  if (field.type === "datetime" && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) || Number.isNaN(new Date(text).getTime()))) return `${label} must be a date and time`;
  if (field.type === "rating" && !["1", "2", "3", "4", "5"].includes(text)) return `${label} must be a rating from 1 to 5`;
  if (textTypes.has(field.type)) {
    if (rules.minLength != null && text.length < rules.minLength) return `${label} must be at least ${rules.minLength} characters`;
    if (rules.maxLength != null && text.length > rules.maxLength) return `${label} must be at most ${rules.maxLength} characters`;
    if (rules.pattern) {
      try {
        if (!new RegExp(rules.pattern).test(text)) return `${label} is not in the required format`;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function fieldVisible(field: FormField, values: Record<string, string>): boolean {
  if (field.type === "heading") return true;
  const when = field.showWhen;
  if (!when?.field) return true;
  const value = (values[when.field] ?? "").trim();
  const expected = (when.equals ?? "").trim();
  // Multi-selects arrive as comma-joined values.
  const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
  switch (when.op ?? "equals") {
    case "not_equals":
      return value !== expected;
    case "contains":
      return parts.includes(expected) || (expected !== "" && value.toLowerCase().includes(expected.toLowerCase()));
    case "one_of":
      return expected.split(",").map((part) => part.trim()).includes(value);
    case "empty":
      return value === "";
    case "not_empty":
      return value !== "";
    default:
      return value === expected;
  }
}

// Turns what an options workflow returned into choices: a list, a list under "options", or the
// first list among its outputs. Items can be text, or objects read with the label and value paths.
export function choicesFromResult(result: unknown, labelPath = "", valuePath = "", depth = 0): { label: string; value: string }[] {
  // Without declared outputs a workflow returns each step's result, so look one level down too.
  if (depth === 0 && result && typeof result === "object" && !Array.isArray(result)) {
    const direct = choicesFromResult(result, labelPath, valuePath, 1);
    if (direct.length > 0) return direct;
    for (const nested of Object.values(result as Record<string, unknown>)) {
      const found = choicesFromResult(nested, labelPath, valuePath, 1);
      if (found.length > 0) return found;
    }
    return [];
  }
  const record = result && typeof result === "object" && !Array.isArray(result) ? (result as Record<string, unknown>) : null;
  const items = Array.isArray(result)
    ? result
    : Array.isArray(record?.options)
      ? (record.options as unknown[])
      : ((Object.values(record ?? {}).find(Array.isArray) as unknown[] | undefined) ?? []);
  return items
    .map((item) => {
      if (item == null || typeof item !== "object") return { label: String(item ?? ""), value: String(item ?? "") };
      const row = item as Record<string, unknown>;
      const value = (valuePath ? pickPath(row, valuePath) : undefined) ?? row.value ?? row.id;
      const label = (labelPath ? pickPath(row, labelPath) : undefined) ?? row.label ?? row.name ?? value;
      return { label: String(label ?? ""), value: String(value ?? "") };
    })
    .filter((choice) => choice.value !== "")
    .slice(0, 500);
}

export function staticChoices(text: string): { label: string; value: string }[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const split = line.indexOf("|");
      if (split === -1) return { value: line, label: line };
      const value = line.slice(0, split).trim();
      const label = line.slice(split + 1).trim() || value;
      return { value, label };
    })
    .filter((choice) => choice.value);
}

export function pickPath(value: unknown, path: string): unknown {
  if (!path) return value;
  let current = value;
  for (const part of path.split(".")) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function rowsFrom(json: unknown, itemsPath: string): unknown[] {
  const root = itemsPath ? pickPath(json, itemsPath) : json;
  if (Array.isArray(root)) return root;
  if (root && typeof root === "object") {
    const first = Object.values(root as Record<string, unknown>).find(Array.isArray);
    if (Array.isArray(first)) return first;
  }
  return [];
}

export function joinApiUrl(base: string, path: string): string {
  const url = new URL(base);
  const extra = path.startsWith("/") ? path : `/${path}`;
  url.pathname = `${url.pathname.replace(/\/$/, "")}${extra}`.replace(/\/{2,}/g, "/");
  return url.toString();
}
