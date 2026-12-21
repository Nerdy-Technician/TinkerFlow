"use server";

import { curateOperations, mergeCuration } from "../packs/curate";
import { findCatalogApp } from "../store/catalog";
import { refsAllowed } from "../auth/scope";
import { refsNeedFullAccess } from "../secrets/refs";
import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { openSecret, sealSecret, toRunAuth, type AuthConfig } from "../credentials/store";
import { getDb } from "../db/client";
import { integrations, operations, workflowSteps, workflows } from "../db/schema";
import { createIntegrationFromSpec } from "../openapi/import";
import { specFromForm } from "../openapi/submit";
import { planSpecSync } from "../openapi/sync";
import { operationIsNoisy } from "../openapi/visibility";
import { chooseHealthPath } from "../integrations/health";
import { authHeaders, describeProbe, probeBaseUrl, type ProbeReport } from "../integrations/probe";
import { assertIconUrl, catalogIconUrl, inspectIconUpload, type IconCatalog } from "../icons/validate";
import { parseTokenResponse } from "../oauth/code";
import { assertRequestAllowed } from "../runner/ssrf";

export async function createIntegration(formData: FormData) {
  const actor = await requireRole("editor");
  let parsed;
  let baseUrl: string | undefined;
  let sourceUrl: string | null = null;
  try {
    ({ parsed, baseUrl, sourceUrl } = await specFromForm(formData));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read that spec";
    redirect(`/integrations/new?error=${encodeURIComponent(message)}`);
  }

  const integration = await createIntegrationFromSpec({ parsed, baseUrl, specSourceUrl: sourceUrl });
  await recordAudit(actor.email, "app.created", integration.name, { id: integration.id, actions: parsed.operations.length });
  const warning = parsed.warnings.length > 0 ? `?notice=${encodeURIComponent(parsed.warnings.join(" "))}` : "";
  redirect(`/integrations/${integration.id}${warning}`);
}

export async function updateIntegration(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  await db
    .update(integrations)
    .set({
      name: String(formData.get("name") ?? "").trim() || "Untitled API",
      description: String(formData.get("description") ?? ""),
      baseUrl: String(formData.get("baseUrl") ?? "").trim().replace(/\/$/, ""),
      allowPrivateNetwork: formData.get("allowPrivateNetwork") === "on",
      ratePerSecond: Math.min(100, Math.max(0, Math.trunc(Number(formData.get("ratePerSecond")) || 0))),
      updatedAt: new Date(),
    })
    .where(eq(integrations.id, id));
  await recordAudit(actor.email, "app.updated", String(formData.get("name") ?? ""), { id });
  revalidatePath(`/integrations/${id}`);
  redirect(`/integrations/${id}`);
}

export async function replaceSpec(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const back = `/integrations/${id}`;
  let parsed;
  let sourceUrl: string | null = null;
  try {
    ({ parsed, sourceUrl } = await specFromForm(formData));
  } catch (error) {
    redirect(`${back}?error=${encodeURIComponent(error instanceof Error ? error.message : "Could not read that spec")}`);
  }

  const db = getDb();
  const [integration] = await db.select().from(integrations).where(eq(integrations.id, id));
  if (!integration) redirect("/integrations");

  const used = new Set(
    (
      await db
        .select({ operationId: workflowSteps.operationId })
        .from(workflowSteps)
        .innerJoin(operations, eq(workflowSteps.operationId, operations.id))
        .where(eq(operations.integrationId, id))
    ).map((row) => row.operationId),
  );
  const existing = await db
    .select({ id: operations.id, operationId: operations.operationId, label: operations.label, description: operations.description, featured: operations.featured })
    .from(operations)
    .where(eq(operations.integrationId, id));
  const curationOf = new Map(existing.map((row) => [row.id, { label: row.label, description: row.description, featured: row.featured }]));
  const packActions = integration.catalogSlug ? findCatalogApp(integration.catalogSlug)?.actions : undefined;
  const plan = planSpecSync(
    existing.map((row) => ({ ...row, inUse: used.has(row.id) })),
    parsed.operations,
  );

  await db.transaction(async (tx) => {
    await tx
      .update(integrations)
      .set({ rawSpec: parsed.document, baseUrl: integration.baseUrl || parsed.baseUrl, specSourceUrl: sourceUrl, updatedAt: new Date() })
      .where(eq(integrations.id, id));
    for (const { id: operationRowId, operation } of plan.update) {
      await tx
        .update(operations)
        .set({
          method: operation.method,
          path: operation.path,
          summary: operation.summary,
          parameters: operation.parameters,
          requestBodySchema: operation.requestBodySchema,
          ...mergeCuration(curationOf.get(operationRowId) ?? { label: "", description: "", featured: false }, packActions?.[operation.operationId]),
        })
        .where(eq(operations.id, operationRowId));
    }
    if (plan.insert.length > 0) {
      await tx.insert(operations).values(
        curateOperations(plan.insert, packActions).map((operation) => ({
          integrationId: id,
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
        })),
      );
    }
    if (plan.remove.length > 0) await tx.delete(operations).where(inArray(operations.id, plan.remove));
  });

  const warning = parsed.warnings.length > 0 ? ` ${parsed.warnings.join(" ")}` : "";
  const notice = `Spec updated: ${plan.update.length} kept, ${plan.insert.length} added, ${plan.remove.length} removed.${
    plan.kept.length > 0 ? ` Still used by workflows, so not removed: ${plan.kept.join(", ")}.` : ""
  }${warning}`;
  await recordAudit(actor.email, "app.spec_replaced", id, { added: plan.insert.length, removed: plan.remove.length, updated: plan.update.length });
  revalidatePath(back);
  redirect(`${back}?notice=${encodeURIComponent(notice)}`);
}

export async function deleteIntegration(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const users = await db
    .selectDistinct({ name: workflows.name })
    .from(workflowSteps)
    .innerJoin(operations, eq(workflowSteps.operationId, operations.id))
    .innerJoin(workflows, eq(workflowSteps.workflowId, workflows.id))
    .where(eq(operations.integrationId, id));
  if (users.length > 0) {
    const names = users.map((row) => row.name).join(", ");
    redirect(`/integrations/${id}?error=${encodeURIComponent(`Remove this app from these workflows first: ${names}.`)}`);
  }
  const [gone] = await db.delete(integrations).where(eq(integrations.id, id)).returning({ name: integrations.name });
  await recordAudit(actor.email, "app.deleted", gone?.name ?? id, { id });
  revalidatePath("/integrations");
  redirect("/integrations");
}

export async function setAppIcon(formData: FormData): Promise<{ error?: string }> {
  await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "That app was not found." };
  const mode = String(formData.get("mode") ?? "");
  const db = getDb();
  try {
    if (mode === "clear") {
      await db
        .update(integrations)
        .set({ iconUrl: null, iconMime: null, iconBytes: null, updatedAt: new Date() })
        .where(eq(integrations.id, id));
    } else if (mode === "catalog") {
      const source = String(formData.get("source") ?? "") as IconCatalog;
      const url = catalogIconUrl(source, String(formData.get("slug") ?? ""), String(formData.get("format") ?? ""));
      await db
        .update(integrations)
        .set({ iconUrl: url, iconMime: null, iconBytes: null, updatedAt: new Date() })
        .where(eq(integrations.id, id));
    } else if (mode === "url") {
      const url = assertIconUrl(String(formData.get("url") ?? ""));
      await db
        .update(integrations)
        .set({ iconUrl: url, iconMime: null, iconBytes: null, updatedAt: new Date() })
        .where(eq(integrations.id, id));
    } else if (mode === "upload") {
      const file = formData.get("file");
      if (!(file instanceof File)) return { error: "Choose an image file." };
      const bytes = Buffer.from(await file.arrayBuffer());
      const mime = inspectIconUpload(bytes, file.type);
      await db
        .update(integrations)
        .set({ iconUrl: null, iconMime: mime, iconBytes: bytes, updatedAt: new Date() })
        .where(eq(integrations.id, id));
    } else {
      return { error: "Choose an icon source." };
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save that icon." };
  }
  revalidatePath("/integrations");
  revalidatePath(`/integrations/${id}`);
  revalidatePath("/workflows");
  return {};
}

export async function updateCredential(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const authType = String(formData.get("authType") ?? "none");
  const db = getDb();
  const [existing] = await db.select().from(integrations).where(eq(integrations.id, id));
  if (!existing) redirect("/integrations");

  const header = String(formData.get("header") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const tokenUrl = String(formData.get("tokenUrl") ?? "").trim();
  const authorizeUrl = String(formData.get("authorizeUrl") ?? "").trim();
  const clientId = String(formData.get("clientId") ?? "").trim();
  const scope = String(formData.get("scope") ?? "").trim();
  const audience = String(formData.get("audience") ?? "").trim();
  const secret = String(formData.get("secret") ?? "");
  const password = String(formData.get("password") ?? "");
  const token = String(formData.get("token") ?? "");
  const clientSecret = String(formData.get("clientSecret") ?? "");

  if (!(await refsAllowed(actor, { secret, password, token, clientSecret }))) redirect(`/integrations/${id}?error=${encodeURIComponent(refsNeedFullAccess)}`);
  let secretCiphertext = authType === "none" ? null : existing.secretCiphertext;
  if (authType === "apiKey" && secret) secretCiphertext = sealSecret({ secret });
  if (authType === "basic" && password) secretCiphertext = sealSecret({ password });
  if (authType === "bearer" && token) secretCiphertext = sealSecret({ token });
  if (authType === "oauth2_client_credentials" && clientSecret) secretCiphertext = sealSecret({ clientSecret });
  if (authType === "oauth2_authorization_code" && clientSecret) {
    const previous = existing.authType === authType ? openSecret(existing.secretCiphertext) : {};
    secretCiphertext = sealSecret({ ...previous, clientSecret });
  }
  if (authType !== existing.authType && authType !== "none") {
    const provided = secret || password || token || clientSecret;
    if (!provided) secretCiphertext = null;
  }

  await db
    .update(integrations)
    .set({
      authType,
      authConfig: { header, username, tokenUrl, authorizeUrl, clientId, scope, ...(audience ? { audience } : {}) },
      secretCiphertext,
      updatedAt: new Date(),
    })
    .where(eq(integrations.id, id));
  await recordAudit(actor.email, "app.updated", String(formData.get("name") ?? ""), { id });
  await recordAudit(actor.email, "app.credential_updated", existing.name, { id, authType });
  revalidatePath(`/integrations/${id}`);
  redirect(`/integrations/${id}`);
}

export async function testAppConnection(_prev: ProbeReport | null, formData: FormData): Promise<ProbeReport> {
  await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const [row] = await getDb().select().from(integrations).where(eq(integrations.id, id));
  if (!row) return describeProbe(null, "That app is gone.");
  if (!row.baseUrl) return describeProbe(null, "Set a base URL before testing the connection.");
  const auth = toRunAuth(row.authType, (row.authConfig ?? {}) as AuthConfig, openSecret(row.secretCiphertext));
  let headers = authHeaders(auth);
  if (auth.type === "oauth2_authorization_code" && !auth.accessToken) return describeProbe(null, "Connect this app before testing it.");
  if (auth.type === "oauth2_client_credentials") {
    try {
      await assertRequestAllowed({ requestUrl: auth.tokenUrl, baseUrl: auth.tokenUrl, allowPrivateNetwork: row.allowPrivateNetwork });
      const response = await fetch(auth.tokenUrl, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams({ grant_type: "client_credentials", client_id: auth.clientId, client_secret: auth.clientSecret, ...(auth.scope ? { scope: auth.scope } : {}), ...(auth.audience ? { audience: auth.audience } : {}) }),
        redirect: "manual",
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return describeProbe(null, `The token URL answered HTTP ${response.status}.`);
      const tokens = parseTokenResponse(await response.json(), Date.now());
      headers = authHeaders({ type: "bearer", token: tokens.accessToken });
    } catch (error) {
      return describeProbe(null, error instanceof Error ? error.message : "Could not get a token.");
    }
  }
  const report = await probeBaseUrl({ baseUrl: row.baseUrl, path: chooseHealthPath(row.rawSpec), allowPrivateNetwork: row.allowPrivateNetwork, headers });
  await recordAudit((await requireRole("editor")).email, "app.connection_tested", row.name, { id, ok: report.ok });
  return report;
}

export async function setOperationHidden(formData: FormData) {
  await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const integrationId = String(formData.get("integrationId") ?? "");
  await getDb().update(operations).set({ hidden: formData.get("hidden") === "true" }).where(eq(operations.id, id));
  revalidatePath(`/integrations/${integrationId}`);
  redirect(`/integrations/${integrationId}`);
}

export async function hideNoisyOperations(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [integration] = await db.select().from(integrations).where(eq(integrations.id, id));
  if (!integration) redirect("/integrations");
  const rows = await db.select().from(operations).where(eq(operations.integrationId, id));
  const document = integration.rawSpec as { security?: unknown; paths?: Record<string, Record<string, { tags?: unknown; security?: unknown }>> };
  const noisy: string[] = [];
  for (const row of rows) {
    const operation = document.paths?.[row.path]?.[row.method.toLowerCase()];
    const tags = Array.isArray(operation?.tags) ? operation.tags.filter((tag): tag is string => typeof tag === "string") : [];
    if (operationIsNoisy({ path: row.path, tags, security: operation?.security, globalSecurity: document.security })) noisy.push(row.id);
  }
  if (noisy.length > 0) await db.update(operations).set({ hidden: true }).where(inArray(operations.id, noisy));
  await recordAudit(actor.email, "app.operations_hidden", integration.name, { id, count: noisy.length });
  revalidatePath(`/integrations/${id}`);
  redirect(`/integrations/${id}?notice=${encodeURIComponent(`Hid ${noisy.length} noisy operations. Hidden actions stay out of the workflow picker.`)}`);
}
