"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { ForbiddenError, requireRole } from "../auth/session";
import { sealSecret, type AuthConfig } from "../credentials/store";
import { getDb } from "../db/client";
import { integrations } from "../db/schema";
import { catalogIconUrl } from "../icons/validate";
import { createIntegrationFromSpec } from "../openapi/import";
import { joinBaseUrl, parseSpec } from "../openapi/parse";
import { findCatalogApp, type CatalogApp } from "../store/catalog";
import { loadRemoteSpec } from "../store/load";
import { installNotice } from "../store/notice";
import { normalizeHost, probeCatalogApp, probeCustom, type ProbeResult } from "../store/probe";

export type ProbeState = { result?: ProbeResult; error?: string; checkedAt?: number } | null;

type StoreForm = {
  app: CatalogApp | null;
  host: string;
  allowPrivateNetwork: boolean;
  version: string;
  specPath: string;
  name: string;
  headers?: Record<string, string>;
  header?: { name: string; value: string };
  saveHeader: boolean;
};

function readForm(formData: FormData): StoreForm {
  const slug = String(formData.get("slug") ?? "");
  const app = slug === "custom" ? null : (findCatalogApp(slug) ?? null);
  if (slug !== "custom" && !app) throw new Error("That app is not in the store.");
  const headerName = String(formData.get("headerName") ?? "").trim();
  const headerValue = String(formData.get("headerValue") ?? "");
  let header: StoreForm["header"];
  if (headerValue) {
    if (!/^[A-Za-z0-9-]{1,64}$/.test(headerName)) throw new Error("Header names use letters, digits, and dashes.");
    if (/[\r\n]/.test(headerValue) || headerValue.length > 4096) throw new Error("That header value is not allowed.");
    header = { name: headerName, value: headerValue };
  }
  return {
    app,
    host: normalizeHost(String(formData.get("host") ?? "")),
    allowPrivateNetwork: formData.get("allowPrivateNetwork") === "on",
    version: String(formData.get("version") ?? "").trim(),
    specPath: String(formData.get("specPath") ?? "").trim(),
    name: String(formData.get("name") ?? "").trim().slice(0, 80),
    headers: header ? { [header.name]: header.value } : undefined,
    header,
    saveHeader: formData.get("saveHeader") === "on",
  };
}

async function runProbe(form: StoreForm) {
  const input = { host: form.host, allowPrivateNetwork: form.allowPrivateNetwork, headers: form.headers, version: form.version };
  return form.app ? probeCatalogApp(form.app, input) : probeCustom({ ...input, specPath: form.specPath });
}

export async function checkStoreApp(_previous: ProbeState, formData: FormData): Promise<ProbeState> {
  try {
    await requireRole("editor");
    return { result: await runProbe(readForm(formData)), checkedAt: Date.now() };
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: error.message };
    return { error: error instanceof Error ? error.message : "The check failed." };
  }
}

export async function installStoreApp(formData: FormData) {
  const actor = await requireRole("editor");
  const slug = String(formData.get("slug") ?? "");
  const back = `/integrations/store/${slug}`;
  let integrationId: string;
  let warnings: string[] = [];
  let credentialSaved = false;
  let host: { reachable: boolean; detail: string } | undefined;
  try {
    const form = readForm(formData);
    const app = form.app;
    const probe = await runProbe(form);
    host = probe.host;
    if (!probe.ok || !probe.specUrl) throw new Error(probe.attempts.at(-1)?.detail ?? "TinkerFlow could not find a spec to install.");
    const hosted = !app || app.spec.kind === "hosted";
    const parsed =
      app?.spec.kind === "inline"
        ? await parseSpec(JSON.stringify(app.spec.document))
        : await loadRemoteSpec(probe.specUrl, {
            format: app?.spec.kind === "published" ? app.spec.format : undefined,
            allowPrivateNetwork: hosted ? form.allowPrivateNetwork : false,
            headers: hosted ? form.headers : undefined,
          });
    warnings = parsed.warnings;

    const authConfig: AuthConfig = {};
    let authType = app?.auth.type ?? "none";
    if (app?.auth.header) authConfig.header = app.auth.header;
    if (app?.auth.username) authConfig.username = app.auth.username;
    if (app?.auth.tokenPath) authConfig.tokenUrl = `${form.host}${app.auth.tokenPath}`;
    if (app?.auth.tokenUrl) authConfig.tokenUrl = app.auth.tokenUrl.replace("{host}", form.host);
    if (app?.auth.scope) authConfig.scope = app.auth.scope;
    if (app?.auth.audience) authConfig.audience = app.auth.audience;
    let secretCiphertext: string | null = null;
    if (form.saveHeader && form.header?.value) {
      authType = "apiKey";
      authConfig.header = form.header.name;
      secretCiphertext = sealSecret({ secret: form.header.value });
    }

    const existing = app ? await getDb().select({ id: integrations.id }).from(integrations).where(eq(integrations.catalogSlug, app.slug)) : [];
    const baseName = form.name || app?.name || parsed.name;
    const integration = await createIntegrationFromSpec({
      parsed,
      name: existing.length > 0 && !form.name ? `${baseName} (${new URL(form.host).host})` : baseName,
      description: app?.summary ?? parsed.description,
      baseUrl: joinBaseUrl(form.host, app?.apiPath ?? parsed.basePath),
      iconUrl: app ? catalogIconUrl(app.icon.source, app.icon.slug, app.icon.format) : null,
      allowPrivateNetwork: form.allowPrivateNetwork,
      authType,
      authConfig,
      catalogSlug: app?.slug ?? null,
      specSourceUrl: probe.specUrl,
      actions: app?.actions,
    });
    credentialSaved = Boolean(secretCiphertext);
    if (secretCiphertext) await getDb().update(integrations).set({ secretCiphertext }).where(eq(integrations.id, integration.id));
    await recordAudit(actor.email, "app.installed", integration.name, { id: integration.id, slug, actions: parsed.operations.length, specUrl: probe.specUrl });
    integrationId = integration.id;
  } catch (error) {
    if (error instanceof ForbiddenError) throw error;
    redirect(`${back}?error=${encodeURIComponent(error instanceof Error ? error.message : "Install failed.")}`);
  }
  revalidatePath("/integrations");
  const notice = installNotice({ warnings, credentialSaved, host });
  redirect(`/integrations/${integrationId}?notice=${encodeURIComponent(notice)}`);
}
