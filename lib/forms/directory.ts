import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { hasRole, type Role } from "../auth/roles";
import { getDb } from "../db/client";
import { tenantMembers, tenants, users } from "../db/schema";

export type FormChoice = { label: string; value: string };

export async function formDirectory(viewer: { id: string; role: Role } | null): Promise<{ users: FormChoice[]; tenants: FormChoice[] }> {
  if (!viewer) return { users: [], tenants: [] };
  const db = getDb();
  const memberships = await db.select({ tenantId: tenantMembers.tenantId }).from(tenantMembers).where(eq(tenantMembers.userId, viewer.id));
  const open = hasRole(viewer.role, "admin") || memberships.length === 0;
  const tenantIds = memberships.map((row) => row.tenantId);
  const tenantRows = open
    ? await db.select({ id: tenants.id, name: tenants.name }).from(tenants).orderBy(asc(tenants.name))
    : tenantIds.length === 0
      ? []
      : await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(inArray(tenants.id, tenantIds)).orderBy(asc(tenants.name));

  const people = open
    ? await db.select({ email: users.email, name: users.name }).from(users).where(isNull(users.disabledAt)).orderBy(asc(users.email)).limit(200)
    : await peopleOnTenants(tenantIds);

  return {
    users: people.map((person) => ({ value: person.email, label: person.name ? `${person.name} (${person.email})` : person.email })),
    tenants: tenantRows.map((tenant) => ({ value: tenant.id, label: tenant.name })),
  };
}

async function peopleOnTenants(tenantIds: string[]): Promise<{ email: string; name: string | null }[]> {
  if (tenantIds.length === 0) return [];
  const db = getDb();
  const memberRows = await db.select({ userId: tenantMembers.userId }).from(tenantMembers).where(inArray(tenantMembers.tenantId, tenantIds));
  const ids = [...new Set(memberRows.map((row) => row.userId))];
  if (ids.length === 0) return [];
  return db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(and(inArray(users.id, ids), isNull(users.disabledAt)))
    .orderBy(asc(users.email))
    .limit(200);
}

export async function tenantNameFor(tenantId: string | null, viewerId: string | null): Promise<string> {
  const db = getDb();
  if (tenantId) {
    const [tenant] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, tenantId));
    if (tenant) return tenant.name;
  }
  if (!viewerId) return "";
  const memberships = await db.select({ tenantId: tenantMembers.tenantId }).from(tenantMembers).where(eq(tenantMembers.userId, viewerId));
  if (memberships.length !== 1) return "";
  const only = memberships[0]?.tenantId;
  if (!only) return "";
  const [tenant] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, only));
  return tenant?.name ?? "";
}
