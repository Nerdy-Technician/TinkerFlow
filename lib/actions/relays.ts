"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { sealSecret } from "../credentials/store";
import { getDb } from "../db/client";
import { credentials, integrations } from "../db/schema";
import { mailApp, mailIconSrc, mailSlug } from "../relays/catalog";

function back(provider: string) {
  return `/integrations/mail/${provider}`;
}

export async function promoteLooseMail() {
  const db = getDb();
  const loose = await db
    .select()
    .from(credentials)
    .where(and(inArray(credentials.authType, ["smtp", "webhook"]), isNull(credentials.integrationId)));
  for (const row of loose) {
    const config = (row.authConfig ?? {}) as { provider?: string; host?: string; port?: string | number };
    const preset = mailApp(String(config.provider ?? "")) ?? mailApp(row.authType === "webhook" ? "other-webhook" : "other-smtp");
    if (!preset) continue;
    const host = String(config.host ?? preset.host);
    const port = Number(config.port) || preset.port || 587;
    const [created] = await db
      .insert(integrations)
      .values({
        name: row.name,
        description: preset.hint,
        baseUrl: preset.kind === "smtp" && host ? `smtp://${host}:${port}` : preset.server,
        allowPrivateNetwork: preset.privateNetwork,
        rawSpec: { builtin: "mail", provider: preset.id },
        authType: preset.kind,
        authConfig: row.authConfig ?? {},
        secretCiphertext: row.secretCiphertext,
        iconUrl: mailIconSrc(preset),
        catalogSlug: mailSlug(preset.id),
      })
      .returning({ id: integrations.id });
    if (!created) continue;
    const [claimed] = await db
      .update(credentials)
      .set({ integrationId: created.id })
      .where(and(eq(credentials.id, row.id), isNull(credentials.integrationId)))
      .returning({ id: credentials.id });
    if (!claimed) await db.delete(integrations).where(eq(integrations.id, created.id));
  }
}

export async function installMailApp(formData: FormData) {
  const actor = await requireRole("editor");
  const preset = mailApp(String(formData.get("provider") ?? ""));
  if (!preset) redirect("/integrations/mail?error=" + encodeURIComponent("That app is not available"));
  const destination = back(preset.id);
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) redirect(`${destination}?error=${encodeURIComponent("Name this app")}`);
  const tenantId = String(formData.get("tenantId") ?? "") || null;
  const built = preset.kind === "smtp" ? readSmtp(formData, preset, true) : readWebhook(formData, preset, true);
  if ("error" in built && built.error) {
    redirect(`${destination}?error=${encodeURIComponent(built.error)}`);
    return;
  }

  const db = getDb();
  const [integration] = await db
    .insert(integrations)
    .values({
      name,
      description: preset.hint,
      baseUrl: built.baseUrl,
      allowPrivateNetwork: built.allowPrivateNetwork,
      rawSpec: { builtin: "mail", provider: preset.id },
      authType: preset.kind,
      authConfig: built.authConfig,
      secretCiphertext: built.secretCiphertext,
      iconUrl: mailIconSrc(preset),
      catalogSlug: mailSlug(preset.id),
    })
    .returning({ id: integrations.id });
  if (!integration) redirect(`${destination}?error=${encodeURIComponent("The app could not be saved")}`);
  await db.insert(credentials).values({
    integrationId: integration.id,
    name,
    authType: preset.kind,
    authConfig: built.authConfig,
    secretCiphertext: built.secretCiphertext,
    tenantId,
  });
  await recordAudit(actor.email, "app.installed", name, { id: integration.id, provider: preset.id, kind: preset.kind });
  revalidatePath("/integrations");
  revalidatePath("/integrations/mail");
  redirect(`/integrations/${integration.id}?notice=${encodeURIComponent("Saved. Pick it on an Email or Notify step. Add another from Mail and webhooks.")}`);
}

export async function updateMailApp(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [existing] = await db.select().from(integrations).where(eq(integrations.id, id));
  if (!existing || (existing.authType !== "smtp" && existing.authType !== "webhook")) {
    redirect("/integrations?error=" + encodeURIComponent("That app was not found"));
  }
  const provider = String((existing.authConfig as { provider?: string } | null)?.provider ?? "");
  const preset = mailApp(provider) ?? mailApp(existing.authType === "webhook" ? "other-webhook" : "other-smtp");
  if (!preset) redirect(`/integrations/${id}?error=${encodeURIComponent("That app was not found")}`);
  const name = String(formData.get("name") ?? "").trim().slice(0, 80) || existing.name;
  const built = preset.kind === "smtp" ? readSmtp(formData, preset, false) : readWebhook(formData, preset, false);
  if ("error" in built && built.error) {
    redirect(`/integrations/${id}?error=${encodeURIComponent(built.error)}`);
    return;
  }
  const secretCiphertext = built.secretCiphertext ?? existing.secretCiphertext;
  const baseUrl = preset.kind === "smtp" || built.secretCiphertext ? built.baseUrl : existing.baseUrl;
  await db
    .update(integrations)
    .set({
      name,
      baseUrl,
      allowPrivateNetwork: built.allowPrivateNetwork,
      authConfig: built.authConfig,
      secretCiphertext,
      updatedAt: new Date(),
    })
    .where(eq(integrations.id, id));
  await db
    .update(credentials)
    .set({ name, authConfig: built.authConfig, secretCiphertext })
    .where(eq(credentials.integrationId, id));
  await recordAudit(actor.email, "app.updated", name, { id, provider: preset.id });
  revalidatePath("/integrations");
  revalidatePath(`/integrations/${id}`);
  redirect(`/integrations/${id}?notice=${encodeURIComponent("Saved.")}`);
}

function readSmtp(formData: FormData, preset: NonNullable<ReturnType<typeof mailApp>>, creating: boolean) {
  const host = String(formData.get("host") ?? "").trim() || preset.host;
  const port = Math.min(65535, Math.max(1, Number(formData.get("port")) || preset.port || 587));
  const username = String(formData.get("username") ?? "").trim() || preset.username;
  const from = String(formData.get("from") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!host || !from) return { error: "A mail server needs a host and a from address" };
  if (creating && !password.trim()) return { error: "A mail server needs a password or API key" };
  const secure = formData.get("secure") === "on";
  const allowPrivateNetwork = formData.get("allowPrivateNetwork") === "on";
  return {
    baseUrl: `smtp://${host}:${port}`,
    allowPrivateNetwork,
    authConfig: {
      provider: preset.id,
      format: "",
      host,
      port: String(port),
      username,
      from,
      secure,
      allowPrivateNetwork,
    },
    secretCiphertext: password.trim() ? sealSecret({ password }) : null,
  };
}

function readWebhook(formData: FormData, preset: NonNullable<ReturnType<typeof mailApp>>, creating: boolean) {
  const url = String(formData.get("url") ?? "").trim();
  if (creating && !url) return { error: "Paste the webhook URL" };
  if (url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { error: "The webhook URL is not valid" };
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { error: "The webhook URL must be http or https" };
  }
  return {
    baseUrl: url ? new URL(url).origin : preset.server,
    allowPrivateNetwork: false,
    authConfig: { provider: preset.id, format: preset.format },
    secretCiphertext: url ? sealSecret({ url }) : null,
  };
}
