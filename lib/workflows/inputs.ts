export type InputLocation = "path" | "query" | "headers" | "body";

export type InputField = {
  location: InputLocation;
  name: string;
  required: boolean;
  type: string;
  description: string;
  options: string[];
};

type Schema = {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  required?: string[];
};

type Parameter = { in?: string; name?: string; required?: boolean; description?: string; schema?: Schema };

const parameterLocations: Record<string, InputLocation> = { path: "path", query: "query", header: "headers" };

export function describeInputs(parameters: unknown, requestBodySchema: unknown): InputField[] {
  const fields: InputField[] = [];
  for (const raw of Array.isArray(parameters) ? (parameters as Parameter[]) : []) {
    const location = raw?.in ? parameterLocations[raw.in] : undefined;
    if (!location || !raw.name) continue;
    fields.push({
      location,
      name: raw.name,
      required: location === "path" || Boolean(raw.required),
      type: schemaType(raw.schema),
      description: raw.description ?? raw.schema?.description ?? "",
      options: enumOptions(raw.schema),
    });
  }
  const body = requestBodySchema as Schema | null;
  if (body?.properties) {
    const required = new Set(body.required ?? []);
    for (const [name, schema] of Object.entries(body.properties)) {
      fields.push({
        location: "body",
        name,
        required: required.has(name),
        type: schemaType(schema),
        description: schema?.description ?? "",
        options: enumOptions(schema),
      });
    }
  }
  return fields;
}

export function hasFreeformBody(requestBodySchema: unknown) {
  const body = requestBodySchema as Schema | null;
  return Boolean(body) && !body?.properties;
}

type Template = Record<string, unknown>;

function parseTemplate(source: string): Template | null {
  try {
    const value = JSON.parse(source) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Template) : null;
  } catch {
    return null;
  }
}

export function readField(source: string, location: InputLocation, name: string): string {
  const section = parseTemplate(source)?.[location];
  if (!section || typeof section !== "object") return "";
  const value = (section as Template)[name];
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function writeField(source: string, field: Pick<InputField, "location" | "name" | "type">, value: string): string | null {
  const template = parseTemplate(source);
  if (!template) return null;
  const current = template[field.location];
  const section: Template = current && typeof current === "object" && !Array.isArray(current) ? { ...(current as Template) } : {};
  if (value === "") delete section[field.name];
  else section[field.name] = coerce(value, field.type);
  return JSON.stringify({ ...template, [field.location]: section }, null, 2);
}

function coerce(value: string, type: string): unknown {
  if (value.includes("{{")) return value;
  if ((type === "integer" || type === "number") && value.trim() !== "" && !Number.isNaN(Number(value))) return Number(value);
  if (type === "boolean" && (value === "true" || value === "false")) return value === "true";
  if (type === "object" || type === "array") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

function schemaType(schema: Schema | undefined) {
  const type = Array.isArray(schema?.type) ? schema.type.find((item) => item !== "null") : schema?.type;
  return type ?? "string";
}

function enumOptions(schema: Schema | undefined) {
  return (schema?.enum ?? []).filter((item) => typeof item === "string" || typeof item === "number").map(String);
}

export function variableSuggestions(priorStepKeys: string[], variableNames: string[] = []): string[] {
  return [
    "{{trigger.body}}",
    ...priorStepKeys.map((key) => `{{steps.${key}.json}}`),
    ...priorStepKeys.map((key) => `{{steps.${key}.status}}`),
    ...variableNames.map((name) => `{{vars.${name}}}`),
  ];
}
