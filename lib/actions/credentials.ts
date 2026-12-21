"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, refsAllowed, scopeAllows } from "../auth/scope";
import { refsNeedFullAccess } from "../secrets/refs";
import { requireRole } from "../auth/session";
import { sealSecret, type AuthConfig } from "../credentials/store";
import { getDb } from "../db/client";
import { credentials } from "../db/schema";

const secretKey: Record<string, string> = {
  apiKey: "secret",
  bearer: "token",
  basic: "password",
  smtp: "password",
  ssh: "privateKey",
  sql: "connectionString",
  ai: "apiKey",
  imap: "password",
  oauth2_client_credentials: "clientSecret",
};

export async function addCredential(formData: FormData) {
  const actor = await requireRole("editor");
  const integrationId = String(formData.get("integrationId") ?? "") || null;
  const name = String(formData.get("name") ?? "").trim();
  const authType = String(formData.get("authType") ?? "bearer");
  const secret = String(formData.get("secret") ?? "");
  if (!name) redirect(back(integrationId, "Name the credential"));
  const key = secretKey[authType];
  if (!key) redirect(back(integrationId, "Choose a credential type"));
  if (!secret.trim()) redirect(back(integrationId, "Enter the secret"));
  const tenantId = String(formData.get("tenantId") ?? "") || null;
  const scope = await getScope(actor);
  if (!(await refsAllowed(actor, { secret }))) redirect(back(integrationId, refsNeedFullAccess));
  if (!scopeAllows(scope, tenantId) || (!scope.all && !tenantId)) redirect(back(integrationId, "Choose one of your tenants for this credential"));
  const authConfig: AuthConfig & { host?: string; port?: string; from?: string; allowPrivateNetwork?: boolean } = {
    header: String(formData.get("header") ?? "") || undefined,
    username: String(formData.get("username") ?? "") || undefined,
    host: String(formData.get("host") ?? "") || undefined,
    port: String(formData.get("port") ?? "") || undefined,
    from: String(formData.get("from") ?? "") || undefined,
    allowPrivateNetwork: formData.get("allowPrivateNetwork") === "on",
    // OAuth client credentials per customer, for example Microsoft Graph with the customer's own tenant id.
    tokenUrl: String(formData.get("tokenUrl") ?? "").trim() || undefined,
    clientId: String(formData.get("clientId") ?? "").trim() || undefined,
    scope: String(formData.get("scope") ?? "").trim() || undefined,
    audience: String(formData.get("audience") ?? "").trim() || undefined,
  };
  await getDb().insert(credentials).values({
    integrationId,
    name,
    authType,
    authConfig,
    secretCiphertext: sealSecret({ [key]: secret }),
    tenantId,
  });
  await recordAudit(actor.email, "credential.created", name, { integrationId, authType });
  revalidatePath(integrationId ? `/integrations/${integrationId}` : "/integrations");
  redirect(integrationId ? `/integrations/${integrationId}?notice=Credential saved` : "/integrations");
}

export async function deleteCredential(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const integrationId = String(formData.get("integrationId") ?? "");
  const [row] = await getDb().select({ tenantId: credentials.tenantId }).from(credentials).where(eq(credentials.id, id));
  const scope = await getScope(actor);
  if (!row || !scopeAllows(scope, row.tenantId) || (!scope.all && !row.tenantId)) redirect(back(integrationId || null, "That credential isn't yours to delete"));
  const [gone] = await getDb().delete(credentials).where(eq(credentials.id, id)).returning({ name: credentials.name });
  await recordAudit(actor.email, "credential.deleted", gone?.name ?? id, { id });
  redirect(`/integrations/${integrationId}`);
}

function back(integrationId: string | null, message: string) {
  return `${integrationId ? `/integrations/${integrationId}` : "/integrations"}?error=${encodeURIComponent(message)}`;
}
