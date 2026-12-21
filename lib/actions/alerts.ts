"use server";

import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope } from "../auth/scope";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { alertRoutes, workflows } from "../db/schema";
import { conditionOperators } from "../runner/condition";
import { saveSettings } from "../settings/store";

// The inbox routes alerts for every customer, so only staff who aren't limited to tenants manage it.
async function manager() {
  const actor = await requireRole("editor");
  if (!(await getScope(actor)).all) redirect("/alerts?error=Only staff who aren't limited to tenants can change the alert inbox");
  return actor;
}

const back = (kind: "notice" | "error", message: string): never => redirect(`/alerts?${kind}=${encodeURIComponent(message)}`);

export async function createInboxToken() {
  const actor = await manager();
  await saveSettings({ alertInboxToken: randomBytes(24).toString("base64url") });
  await recordAudit(actor.email, "alerts.token_set", "", {});
  back("notice", "New inbox address made. Update any tool that used the old one.");
}

export async function addAlertRoute(formData: FormData) {
  const actor = await manager();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const workflowId = String(formData.get("workflowId") ?? "");
  const op = String(formData.get("op") ?? "equals");
  if (!name) back("error", "Name the route.");
  const db = getDb();
  const [workflow] = await db.select({ id: workflows.id }).from(workflows).where(eq(workflows.id, workflowId));
  if (!workflow) back("error", "Choose the workflow this route starts.");
  if (!(conditionOperators as readonly string[]).includes(op)) back("error", "Choose a comparison.");
  const existing = await db.select({ position: alertRoutes.position }).from(alertRoutes);
  await db.insert(alertRoutes).values({
    name,
    workflowId,
    op,
    field: String(formData.get("field") ?? "").trim().slice(0, 300),
    value: String(formData.get("value") ?? "").trim().slice(0, 300),
    tenantField: String(formData.get("tenantField") ?? "").trim().slice(0, 300),
    position: Math.max(0, ...existing.map((row) => row.position)) + 1,
  });
  await recordAudit(actor.email, "alerts.route_added", name, { workflowId });
  back("notice", "Route added.");
}

export async function moveAlertRoute(routeId: string, direction: "up" | "down") {
  await manager();
  const db = getDb();
  const routes = await db.select().from(alertRoutes).orderBy(asc(alertRoutes.position), asc(alertRoutes.createdAt));
  const index = routes.findIndex((route) => route.id === routeId);
  const swap = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || swap < 0 || swap >= routes.length) redirect("/alerts");
  const order = [...routes];
  [order[index], order[swap]] = [order[swap]!, order[index]!];
  for (const [position, route] of order.entries()) await db.update(alertRoutes).set({ position }).where(eq(alertRoutes.id, route.id));
  redirect("/alerts");
}

export async function toggleAlertRoute(routeId: string, enabled: boolean) {
  await manager();
  await getDb().update(alertRoutes).set({ enabled }).where(eq(alertRoutes.id, routeId));
  redirect("/alerts");
}

export async function deleteAlertRoute(routeId: string) {
  const actor = await manager();
  await getDb().delete(alertRoutes).where(eq(alertRoutes.id, routeId));
  await recordAudit(actor.email, "alerts.route_deleted", routeId, {});
  back("notice", "Route deleted.");
}

export async function setAlertFallback(formData: FormData) {
  const actor = await manager();
  const workflowId = String(formData.get("workflowId") ?? "");
  if (workflowId) {
    const [workflow] = await getDb().select({ id: workflows.id }).from(workflows).where(eq(workflows.id, workflowId));
    if (!workflow) back("error", "That workflow no longer exists.");
  }
  await saveSettings({ alertFallbackWorkflowId: workflowId });
  await recordAudit(actor.email, "alerts.fallback_set", workflowId, {});
  back("notice", workflowId ? "Fallback workflow saved." : "Unmatched alerts are now only logged.");
}
