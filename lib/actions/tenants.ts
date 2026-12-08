"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, refsAllowed, scopeAllows } from "../auth/scope";
import { refsNeedFullAccess } from "../secrets/refs";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { tenantMembers, tenantVariables, tenants, users } from "../db/schema";
import { sealVariable, variableNamePattern } from "../variables/store";

function slugify(name: string) {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
  return slug || "tenant";
}

export async function createTenant(formData: FormData) {
  const actor = await requireRole("editor");
  if (!(await getScope(actor)).all) redirect("/tenants?error=Only staff who aren't limited to tenants can add tenants");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) redirect("/tenants?error=Name the tenant");
  const [tenant] = await getDb().insert(tenants).values({ name, slug: slugify(name) }).returning();
  await recordAudit(actor.email, "tenant.created", name, { id: tenant?.id });
  redirect(tenant ? `/tenants/${tenant.id}` : "/tenants");
}

export async function saveTenantVariable(formData: FormData) {
  const actor = await requireRole("editor");
  const tenantId = String(formData.get("tenantId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!tenantId || !scopeAllows(await getScope(actor), tenantId)) redirect("/tenants");
  const value = String(formData.get("value") ?? "");
  const secret = formData.get("secret") === "on";
  if (!variableNamePattern.test(name)) redirect(`/tenants/${tenantId}?error=Variable names look like client_id`);
  if (!(await refsAllowed(actor, { value }))) redirect(`/tenants/${tenantId}?error=${encodeURIComponent(refsNeedFullAccess)}`);
  await getDb()
    .insert(tenantVariables)
    .values({ tenantId, name, secret, value: secret ? null : value, valueCiphertext: secret ? sealVariable(value) : null })
    .onConflictDoUpdate({
      target: [tenantVariables.tenantId, tenantVariables.name],
      set: { secret, value: secret ? null : value, valueCiphertext: secret ? sealVariable(value) : null },
    });
  await recordAudit(actor.email, "tenant.variable_saved", name, { tenantId, secret });
  revalidatePath(`/tenants/${tenantId}`);
  redirect(`/tenants/${tenantId}?notice=Variable saved`);
}

export async function saveTenantParent(formData: FormData) {
  const actor = await requireRole("editor");
  const tenantId = String(formData.get("tenantId") ?? "");
  const parentId = String(formData.get("parentId") ?? "") || null;
  const scope = await getScope(actor);
  if (!tenantId || !scopeAllows(scope, tenantId) || (parentId && !scopeAllows(scope, parentId))) redirect("/tenants");
  if (parentId === tenantId) redirect(`/tenants/${tenantId}?error=A tenant cannot be its own parent`);
  const db = getDb();
  const seen = new Set<string>([tenantId]);
  let current = parentId;
  for (let depth = 0; depth < 8 && current; depth += 1) {
    if (seen.has(current)) redirect(`/tenants/${tenantId}?error=That parent would make a loop`);
    seen.add(current);
    const [row] = await db.select({ parentId: tenants.parentId }).from(tenants).where(eq(tenants.id, current));
    current = row?.parentId ?? null;
  }
  await db.update(tenants).set({ parentId }).where(eq(tenants.id, tenantId));
  await recordAudit(actor.email, "tenant.parent_set", tenantId, { parentId });
  revalidatePath(`/tenants/${tenantId}`);
  redirect(`/tenants/${tenantId}?notice=Parent saved`);
}

export async function addTenantMember(formData: FormData) {
  const actor = await requireRole("admin");
  const tenantId = String(formData.get("tenantId") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const [user] = await getDb().select().from(users).where(eq(users.email, email));
  if (!user) redirect(`/tenants/${tenantId}?error=No user with that email`);
  await getDb().insert(tenantMembers).values({ tenantId, userId: user.id }).onConflictDoNothing();
  await recordAudit(actor.email, "tenant.member_added", email, { tenantId });
  redirect(`/tenants/${tenantId}?notice=User limited to this tenant`);
}

export async function removeTenantMember(formData: FormData) {
  const actor = await requireRole("admin");
  const tenantId = String(formData.get("tenantId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  await getDb().delete(tenantMembers).where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, userId)));
  await recordAudit(actor.email, "tenant.member_removed", userId, { tenantId });
  redirect(`/tenants/${tenantId}`);
}
