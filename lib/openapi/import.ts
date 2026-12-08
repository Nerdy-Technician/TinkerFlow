import type { AuthConfig } from "../credentials/store";
import { getDb } from "../db/client";
import { integrations, operations } from "../db/schema";
import { curateOperations } from "../packs/curate";
import type { PackAction } from "../store/catalog";
import type { ParsedSpec } from "./parse";

export async function createIntegrationFromSpec(input: {
  parsed: ParsedSpec;
  name?: string;
  description?: string;
  baseUrl?: string;
  iconUrl?: string | null;
  allowPrivateNetwork?: boolean;
  authType?: string;
  authConfig?: AuthConfig;
  catalogSlug?: string | null;
  specSourceUrl?: string | null;
  actions?: Record<string, PackAction>;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [integration] = await tx
      .insert(integrations)
      .values({
        name: input.name ?? input.parsed.name,
        description: input.description ?? input.parsed.description,
        baseUrl: input.baseUrl ?? input.parsed.baseUrl,
        rawSpec: input.parsed.document,
        iconUrl: input.iconUrl ?? null,
        allowPrivateNetwork: input.allowPrivateNetwork ?? false,
        authType: input.authType ?? "none",
        authConfig: input.authConfig ?? {},
        catalogSlug: input.catalogSlug ?? null,
        specSourceUrl: input.specSourceUrl ?? null,
      })
      .returning();
    if (!integration) throw new Error("Integration was not saved");
    const rows = curateOperations(input.parsed.operations, input.actions).map((operation) => ({
      integrationId: integration.id,
      operationId: operation.operationId,
      method: operation.method,
      path: operation.path,
      summary: operation.summary,
      parameters: operation.parameters,
      requestBodySchema: operation.requestBodySchema,
      hidden: operation.hidden === true,
      label: operation.label,
      description: operation.description,
      featured: operation.featured,
    }));
    for (let index = 0; index < rows.length; index += 200) await tx.insert(operations).values(rows.slice(index, index + 200));
    return integration;
  });
}
