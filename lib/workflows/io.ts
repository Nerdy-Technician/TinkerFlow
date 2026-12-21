// A workflow's declared inputs and outputs, so callers get a form and type checks.

export const inputTypes = ["text", "number", "boolean", "json"] as const;
export type InputType = (typeof inputTypes)[number];
export type WorkflowInput = { name: string; label: string; type: InputType; required: boolean; default: string };
export type WorkflowOutput = { name: string; value: string };

const namePattern = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

export function parseInputs(raw: unknown): WorkflowInput[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {}))
    .map((item) => ({
      name: String(item.name ?? "").trim(),
      label: String(item.label ?? "").trim().slice(0, 80),
      type: (inputTypes as readonly string[]).includes(String(item.type)) ? (item.type as InputType) : "text",
      required: item.required === true,
      default: String(item.default ?? "").slice(0, 2000),
    }))
    .filter((item) => namePattern.test(item.name) && !seen.has(item.name) && Boolean(seen.add(item.name)))
    .slice(0, 30);
}

export function parseOutputs(raw: unknown): WorkflowOutput[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {}))
    .map((item) => ({ name: String(item.name ?? "").trim(), value: String(item.value ?? "").slice(0, 2000) }))
    .filter((item) => namePattern.test(item.name) && !seen.has(item.name) && Boolean(seen.add(item.name)))
    .slice(0, 30);
}

type Applied = { ok: true; value: Record<string, unknown> } | { ok: false; error: string };

// Fills defaults, converts each declared input to its type, and reports what's missing or wrong.
// Keys that aren't declared pass through untouched.
export function applyInputs(fields: WorkflowInput[], input: unknown): Applied {
  if (fields.length === 0) return { ok: true, value: input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {} };
  const source = input && typeof input === "object" && !Array.isArray(input) ? { ...(input as Record<string, unknown>) } : {};
  const problems: string[] = [];
  for (const field of fields) {
    let value = source[field.name];
    if (value === undefined || value === null || value === "") value = field.default === "" ? undefined : field.default;
    if (value === undefined) {
      if (field.required) problems.push(`${field.label || field.name} is required`);
      continue;
    }
    const converted = convert(field.type, value);
    if (converted.ok) source[field.name] = converted.value;
    else problems.push(`${field.label || field.name} ${converted.error}`);
  }
  return problems.length > 0 ? { ok: false, error: `${problems.join("; ")}.` } : { ok: true, value: source };
}

function convert(type: InputType, value: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  if (type === "text") return { ok: true, value: typeof value === "string" ? value : JSON.stringify(value) };
  if (type === "number") {
    const number = typeof value === "number" ? value : Number(String(value).trim());
    return Number.isFinite(number) && String(value).trim() !== "" ? { ok: true, value: number } : { ok: false, error: "must be a number" };
  }
  if (type === "boolean") {
    if (typeof value === "boolean") return { ok: true, value };
    const text = String(value).trim().toLowerCase();
    if (["true", "yes", "1"].includes(text)) return { ok: true, value: true };
    if (["false", "no", "0"].includes(text)) return { ok: true, value: false };
    return { ok: false, error: "must be true or false" };
  }
  if (typeof value !== "string") return { ok: true, value };
  try {
    return { ok: true, value: JSON.parse(value) };
  } catch {
    return { ok: false, error: "must be valid JSON" };
  }
}
