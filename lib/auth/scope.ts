import { eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "../db/client";
import { tenantMembers } from "../db/schema";
import { containsRef } from "../secrets/refs";
import type { Role } from "./roles";

// A user who isn't an admin and belongs to tenants only sees those tenants'
// rows plus rows with no tenant. Everyone else sees everything, so an
// install without tenants behaves exactly as before.
export type Scope = { all: true } | { all: false; tenantIds: string[] };

export function decideScope(role: Role, memberships: string[]): Scope {
  if (role === "admin" || memberships.length === 0) return { all: true };
  return { all: false, tenantIds: memberships };
}

export async function getScope(user: { id: string; role: Role }): Promise<Scope> {
  if (user.role === "admin") return { all: true };
  const rows = await getDb().select({ tenantId: tenantMembers.tenantId }).from(tenantMembers).where(eq(tenantMembers.userId, user.id));
  return decideScope(user.role, rows.map((row) => row.tenantId));
}

export function scopeAllows(scope: Scope, tenantId: string | null | undefined): boolean {
  if (scope.all || !tenantId) return true;
  return scope.tenantIds.includes(tenantId);
}

export function tenantFilter(scope: Scope, column: PgColumn): SQL | undefined {
  if (scope.all) return undefined;
  if (scope.tenantIds.length === 0) return isNull(column);
  return or(isNull(column), inArray(column, scope.tenantIds));
}

export async function refsAllowed(user: { id: string; role: Role }, values: Record<string, string>): Promise<boolean> {
  if (!containsRef(values)) return true;
  return (await getScope(user)).all;
}
