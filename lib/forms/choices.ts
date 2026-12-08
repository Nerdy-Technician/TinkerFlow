import { eq } from "drizzle-orm";
import { openSecret } from "../credentials/store";
import { getDb } from "../db/client";
import { integrations, operations } from "../db/schema";
import { assertRequestAllowed } from "../runner/ssrf";
import type { FormField } from "../workflows/types";
import { fieldVisible, joinApiUrl, pickPath, rowsFrom, staticChoices } from "./parse";

export { fieldVisible, joinApiUrl, pickPath, rowsFrom, staticChoices };

function authHeaders(authType: string, authConfig: { header?: string; username?: string }, secret: Record<string, string>): Headers {
  const headers = new Headers({ accept: "application/json" });
  if (authType === "apiKey" && secret.secret) headers.set(authConfig.header || "X-API-Key", secret.secret);
  if (authType === "bearer" && secret.token) headers.set("authorization", `Bearer ${secret.token}`);
  if (authType === "basic") headers.set("authorization", `Basic ${Buffer.from(`${authConfig.username ?? ""}:${secret.password ?? ""}`).toString("base64")}`);
  if ((authType === "oauth2_authorization_code" || authType === "oauth2_client_credentials") && secret.accessToken) {
    headers.set("authorization", `Bearer ${secret.accessToken}`);
  }
  return headers;
}

export async function choicesForField(field: FormField): Promise<{ label: string; value: string }[]> {
  const manual = staticChoices(field.options ?? "");
  const listed = field.type === "select" || field.type === "radio" || field.type === "multiselect";
  if (!listed || !field.operationId) return manual;
  try {
    const live = await operationChoices(field);
    return live.length > 0 ? live : manual;
  } catch (error) {
    console.error("form choices failed", error);
    return manual;
  }
}

async function operationChoices(field: FormField): Promise<{ label: string; value: string }[]> {
  const db = getDb();
  const [row] = await db
    .select({
      method: operations.method,
      path: operations.path,
      baseUrl: integrations.baseUrl,
      authType: integrations.authType,
      authConfig: integrations.authConfig,
      secretCiphertext: integrations.secretCiphertext,
      allowPrivateNetwork: integrations.allowPrivateNetwork,
    })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .where(eq(operations.id, field.operationId ?? ""));
  if (!row || row.method.toUpperCase() !== "GET" || row.path.includes("{")) return [];
  const url = joinApiUrl(row.baseUrl, row.path);
  await assertRequestAllowed({ requestUrl: url, baseUrl: row.baseUrl, allowPrivateNetwork: row.allowPrivateNetwork });
  const secret = openSecret(row.secretCiphertext);
  const config = (row.authConfig ?? {}) as { header?: string; username?: string };
  const response = await fetch(url, { headers: authHeaders(row.authType, config, secret), signal: AbortSignal.timeout(8000) });
  if (!response.ok) return [];
  const json: unknown = await response.json();
  const labelPath = field.labelPath || "name";
  const valuePath = field.valuePath || "id";
  return rowsFrom(json, field.itemsPath ?? "")
    .slice(0, 200)
    .map((item) => {
      const value = pickPath(item, valuePath);
      const label = pickPath(item, labelPath) ?? value;
      return { value: value == null ? "" : String(value), label: label == null ? "" : String(label) };
    })
    .filter((choice) => choice.value);
}
