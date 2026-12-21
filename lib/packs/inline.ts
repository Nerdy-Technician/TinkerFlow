// Helpers for the small OpenAPI documents packs carry when their app publishes none.

export type Param = { name: string; in: "path" | "query" | "header"; required?: boolean; description?: string; schema?: Record<string, unknown> };
export type Op = { method: string; path: string; operationId: string; summary: string; parameters?: Param[]; body?: Record<string, unknown>; bodyType?: string };

// Builds the small OpenAPI document a pack carries when its app publishes none.
export function inlineSpec(title: string, scheme: Record<string, unknown>, ops: Op[]): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const op of ops) {
    paths[op.path] ??= {};
    paths[op.path]![op.method] = {
      operationId: op.operationId,
      summary: op.summary,
      parameters: op.parameters ?? [],
      ...(op.body ? { requestBody: { required: true, content: { [op.bodyType ?? "application/json"]: { schema: op.body } } } } : {}),
      responses: { "200": { description: "OK" } },
    };
  }
  return {
    openapi: "3.0.3",
    info: { title, version: "pack-1" },
    components: { securitySchemes: { auth: scheme } },
    security: [{ auth: [] }],
    paths,
  };
}

export const path = (name: string, description?: string): Param => ({ name, in: "path", required: true, description, schema: { type: "string" } });
export const query = (name: string, description?: string): Param => ({ name, in: "query", description, schema: { type: "string" } });
// OpenAPI 3.0 rejects an empty required list, so it's left out when nothing is required.
export const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, ...(required.length > 0 ? { required } : {}) });
export const header = (name: string, description?: string): Param => ({ name, in: "header", description, schema: { type: "string" } });

