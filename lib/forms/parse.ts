import type { FormField, FormFieldRules } from "../workflows/types";

const textTypes = new Set(["text", "textarea", "email", "password"]);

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
  return (values[when.field] ?? "") === when.equals;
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
