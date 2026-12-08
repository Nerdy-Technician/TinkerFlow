import { fieldProblem, fieldVisible } from "./parse";
import type { FormField } from "../workflows/types";

const fileLimit = 4 * 1024 * 1024;

export type FormBody = Record<string, string | string[] | { name: string; type: string; data: string }>;

export async function collectFormBody(
  fields: FormField[],
  formData: FormData,
  input: { tenantName: string; users: string[]; tenants: string[] },
): Promise<{ error: string | null; body: FormBody }> {
  const raw: Record<string, string> = {};
  const files = new Map<string, File>();
  const lists = new Map<string, string[]>();
  for (const field of fields) {
    if (field.type === "heading" || !field.key) continue;
    if (field.type === "file") {
      const file = formData.get(field.key);
      if (file instanceof File && file.size > 0) {
        files.set(field.key, file);
        raw[field.key] = file.name;
      } else raw[field.key] = "";
      continue;
    }
    if (field.type === "multiselect") {
      const values = formData.getAll(field.key).map((item) => String(item).trim()).filter(Boolean);
      lists.set(field.key, values);
      raw[field.key] = values.join(",");
      continue;
    }
    if (field.type === "hidden" && field.prefill === "tenant") {
      raw[field.key] = input.tenantName;
      continue;
    }
    raw[field.key] = String(formData.get(field.key) ?? "").trim();
  }

  const body: FormBody = {};
  const users = new Set(input.users);
  const tenants = new Set(input.tenants);
  for (const field of fields) {
    if (field.type === "heading" || !field.key || !fieldVisible(field, raw)) continue;
    const label = field.label || field.key;
    if (field.type === "file") {
      const file = files.get(field.key);
      if (!file) {
        if (field.required) return { error: `${label} is required`, body: {} };
        continue;
      }
      if (file.size > fileLimit) return { error: `${label} must be 4 MB or smaller`, body: {} };
      body[field.key] = { name: file.name, type: file.type, data: Buffer.from(await file.arrayBuffer()).toString("base64") };
      continue;
    }
    if (field.type === "user" || field.type === "tenant") {
      const value = raw[field.key] ?? "";
      const allowed = field.type === "user" ? users : tenants;
      if (value && !allowed.has(value)) return { error: `${label} is not in the list`, body: {} };
      const problem = fieldProblem(field, value);
      if (problem) return { error: problem, body: {} };
      if (value) body[field.key] = value;
      continue;
    }
    if (field.type === "multiselect") {
      const values = lists.get(field.key) ?? [];
      const problem = fieldProblem(field, values.join(","));
      if (problem) return { error: problem, body: {} };
      if (values.length > 0) body[field.key] = values;
      continue;
    }
    const value = raw[field.key] ?? "";
    const problem = fieldProblem(field, value);
    if (problem) return { error: problem, body: {} };
    if (field.type === "checkbox") {
      if (value === "yes") body[field.key] = "yes";
      continue;
    }
    if (value || field.type === "hidden") body[field.key] = value;
  }
  return { error: null, body };
}
