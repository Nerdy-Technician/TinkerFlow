import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { runs, tenantMembers, tenants, users, workflows } from "../db/schema";

export async function insertRunsForWorkflow(
  workflowId: string,
  payload: { body?: unknown },
  source = "",
  userId?: string,
  onlyTenantId?: string,
  options: { useDraft?: boolean } = {},
) {
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.id, workflowId));
  if (!workflow) return [];
  const found = await tenantsForRun(workflow.tenantMode, workflow.tenantId, userId);
  const targets = onlyTenantId ? found.filter((tenant) => tenant.id === onlyTenantId) : found;
  if (onlyTenantId && targets.length === 0) return [];
  if ((workflow.tenantMode === "each" || workflow.tenantMode === "one") && targets.length === 0) return [];
  const [starter] = userId ? await db.select({ email: users.email }).from(users).where(eq(users.id, userId)) : [];
  const created = [];
  const list = targets.length > 0 ? targets : [null];
  for (const tenant of list) {
    const body = withTenant(payload.body, tenant);
    const [run] = await db
      .insert(runs)
      .values({ workflowId, status: "queued", source, startedBy: starter?.email ?? "", tenantId: tenant?.id ?? null, triggerPayload: { body }, useDraft: options.useDraft === true })
      .returning();
    if (run) created.push(run);
  }
  return created;
}

async function tenantsForRun(mode: string, tenantId: string | null, userId?: string) {
  if (mode !== "one" && mode !== "each") return [];
  const db = getDb();
  if (mode === "one") {
    if (!tenantId) return [];
    const scoped = userId ? await db.select().from(tenantMembers).where(eq(tenantMembers.userId, userId)) : [];
    if (scoped.length > 0 && !scoped.some((row) => row.tenantId === tenantId)) return [];
    return db.select().from(tenants).where(eq(tenants.id, tenantId));
  }
  const all = await db.select().from(tenants);
  if (!userId) return all;
  const member = await db.select().from(tenantMembers).where(eq(tenantMembers.userId, userId));
  if (member.length === 0) return all;
  const allowed = new Set(member.map((row) => row.tenantId));
  return all.filter((tenant) => allowed.has(tenant.id));
}

function withTenant(body: unknown, tenant: { id: string; name: string; slug: string } | null) {
  if (!tenant) return body ?? {};
  const stamp = { id: tenant.id, name: tenant.name, slug: tenant.slug };
  if (body && typeof body === "object" && !Array.isArray(body)) return { ...(body as Record<string, unknown>), tenant: stamp };
  return { value: body ?? {}, tenant: stamp };
}
