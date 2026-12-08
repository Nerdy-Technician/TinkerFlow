import { eq } from "drizzle-orm";
import Link from "next/link";
import { Notices, PageBody, PageHeader } from "@/components/ui";
import { createTenant } from "@/lib/actions/tenants";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { tenantMembers, tenants } from "@/lib/db/schema";

export default async function TenantsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await currentUser();
  const { error, notice } = await searchParams;
  const db = getDb();
  const rows = await db.select().from(tenants);
  const member = hasRole(user.role, "admin") ? [] : await db.select().from(tenantMembers).where(eq(tenantMembers.userId, user.id));
  const allowed = new Set(member.map((row) => row.tenantId));
  const visible = member.length === 0 ? rows : rows.filter((row) => allowed.has(row.id));

  return (
    <>
      <PageHeader title="Tenants" description="A customer with its own variables and credentials. Workflows can run for one tenant or for each of them." />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        <ul className="panel divide-y divide-line">
          {visible.length === 0 ? <li className="p-4 text-sm text-muted">No tenants yet.</li> : null}
          {visible.map((tenant) => (
            <li key={tenant.id}>
              <Link href={`/tenants/${tenant.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-sunken">
                <span className="font-medium">{tenant.name}</span>
                <span className="font-mono text-xs text-muted">{tenant.slug}</span>
              </Link>
            </li>
          ))}
        </ul>
        {hasRole(user.role, "editor") ? (
          <form action={createTenant} className="flex max-w-md gap-2">
            <input name="name" required placeholder="Customer name" aria-label="Tenant name" className="field" />
            <button type="submit" className="btn btn-primary btn-sm">
              Add tenant
            </button>
          </form>
        ) : null}
      </PageBody>
    </>
  );
}
