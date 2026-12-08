import { eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "../db/client";
import { tenantMembers } from "../db/schema";
import { containsRef } from "../secrets/refs";
import type { Role } from "./roles";

// A user who isn't an admin and belongs to tenants only sees those tenants'
// rows plus rows with no tenant. Everyone else sees everything, so an
// install without tenants behaves exactly as before.
// A strict scope (a token tied to one tenant) doesn't see untenanted rows either.
export type Scope = { all: true } | { all: false; tenantIds: string[]; strict?: boolean };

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
  if (scope.all) return true;
  if (!tenantId) return !scope.strict;
  return scope.tenantIds.includes(tenantId);
}

export function tenantFilter(scope: Scope, column: PgColumn): SQL | undefined {
  if (scope.all) return undefined;
  if (scope.strict) return scope.tenantIds.length > 0 ? inArray(column, scope.tenantIds) : sql`false`;
  if (scope.tenantIds.length === 0) return isNull(column);
  return or(isNull(column), inArray(column, scope.tenantIds));
}

export async function refsAllowed(user: { id: string; role: Role }, values: Record<string, string>): Promise<boolean> {
  if (!containsRef(values)) return true;
  return (await getScope(user)).all;
}

// What a token may see: its own tenant, only while its owner can still see that tenant.
export function tokenScope(tokenTenantId: string | null, ownerScope: Scope): Scope | null {
  if (!tokenTenantId) return ownerScope;
  if (!scopeAllows(ownerScope, tokenTenantId)) return null;
  return { all: false, tenantIds: [tokenTenantId], strict: true };
}

// "Each tenant" workflows run once per tenant in scope, so any scoped caller may see them.
export function workflowVisible(scope: Scope, workflow: { tenantMode: string; tenantId: string | null }): boolean {
  if (scope.all || workflow.tenantMode === "each") return true;
  if (workflow.tenantMode === "none") return !("strict" in scope && scope.strict);
  return scopeAllows(scope, workflow.tenantId);
}
