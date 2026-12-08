"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { portals } from "../db/schema";
import { formAccessMode } from "../forms/access";

function cleanAccent(value: string): string {
  const text = value.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(text) ? text : "";
}

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => String(item)).filter((item) => /^[0-9a-f-]{36}$/i.test(item)))].slice(0, 40);
}

export async function createPortal() {
  const actor = await requireRole("editor");
  const [portal] = await getDb()
    .insert(portals)
    .values({ name: "Client portal", token: randomBytes(24).toString("base64url") })
    .returning();
  if (!portal) redirect("/apps?error=Could not create the app");
  await recordAudit(actor.email, "portal.created", portal.name, { id: portal.id });
  redirect(`/apps/${portal.id}`);
}

export async function savePortal(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120) || "Client portal";
  const intro = String(formData.get("intro") ?? "").trim().slice(0, 500);
  const access = formAccessMode(formData.get("access"));
  const tenantId = access === "tenant" ? String(formData.get("tenantId") ?? "") || null : null;
  const accent = cleanAccent(String(formData.get("accent") ?? ""));
  const formIds = cleanIds(formData.getAll("formId"));
  const [portal] = await getDb()
    .update(portals)
    .set({ name, intro, access, tenantId, accent, formIds, updatedAt: new Date() })
    .where(eq(portals.id, id))
    .returning();
  if (!portal) redirect("/apps?error=That app is gone");
  await recordAudit(actor.email, "portal.updated", portal.name, { id: portal.id });
  redirect(`/apps/${portal.id}?notice=Saved`);
}

export async function deletePortal(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const [portal] = await getDb().delete(portals).where(eq(portals.id, id)).returning();
  if (portal) await recordAudit(actor.email, "portal.deleted", portal.name, { id: portal.id });
  redirect("/apps");
}
