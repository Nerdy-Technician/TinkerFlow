import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Notices, PageBody, PageHeader, Section } from "@/components/ui";
import { addTenantMember, removeTenantMember, saveTenantParent, saveTenantVariable } from "@/lib/actions/tenants";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { tenantMembers, tenantVariables, tenants, users } from "@/lib/db/schema";

export default async function TenantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const { error, notice } = await searchParams;
  const db = getDb();
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id));
  if (!tenant) notFound();
  if (!hasRole(user.role, "admin")) {
    const member = await db.select().from(tenantMembers).where(eq(tenantMembers.userId, user.id));
    if (member.length > 0 && !member.some((row) => row.tenantId === id)) notFound();
  }
  const variables = await db.select().from(tenantVariables).where(eq(tenantVariables.tenantId, id));
  const others = await db.select().from(tenants);
  const members = await db
    .select({ userId: users.id, email: users.email, name: users.name })
    .from(tenantMembers)
    .innerJoin(users, eq(tenantMembers.userId, users.id))
    .where(eq(tenantMembers.tenantId, id));
  const canEdit = hasRole(user.role, "editor");

  return (
    <>
      <PageHeader back={{ href: "/tenants", label: "Tenants" }} title={tenant.name} description="Variables here override the parent tenant, then workspace variables of the same name, while a run is for this tenant." />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        {canEdit ? (
          <Section title="Parent" description="This tenant inherits the parent's variables and overrides any name it sets itself.">
            <form action={saveTenantParent} className="flex gap-2">
              <input type="hidden" name="tenantId" value={id} />
              <select name="parentId" aria-label="Parent tenant" defaultValue={tenant.parentId ?? ""} className="field">
                <option value="">No parent</option>
                {others
                  .filter((item) => item.id !== id)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </select>
              <button type="submit" className="btn btn-sm">
                Save
              </button>
            </form>
          </Section>
        ) : null}
        <Section title="Variables" description="Use them as {{vars.name}}. Secrets are sealed and not shown again.">
          <ul className="mb-3 grid gap-1">
            {variables.map((variable) => (
              <li key={variable.id} className="font-mono text-xs">
                {variable.name} {variable.secret ? <span className="text-muted">secret</span> : <span className="text-muted">{variable.value}</span>}
              </li>
            ))}
          </ul>
          {canEdit ? (
            <form action={saveTenantVariable} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <input type="hidden" name="tenantId" value={id} />
              <input name="name" required placeholder="name" aria-label="Variable name" className="field font-mono" />
              <input name="value" placeholder="value" aria-label="Variable value" className="field" />
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" name="secret" /> Secret
              </label>
              <button type="submit" className="btn btn-sm">
                Save
              </button>
            </form>
          ) : null}
        </Section>
        <Section title="People" description="A user listed on any tenant only sees those tenants. Leave everyone off a tenant and they can still see all of them.">
          <ul className="mb-3 grid gap-2">
            {members.map((member) => (
              <li key={member.userId} className="flex items-center justify-between gap-2 text-sm">
                <span>{member.name || member.email}</span>
                {hasRole(user.role, "admin") ? (
                  <form action={removeTenantMember}>
                    <input type="hidden" name="tenantId" value={id} />
                    <input type="hidden" name="userId" value={member.userId} />
                    <button type="submit" className="btn btn-ghost btn-sm">
                      Remove
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          {hasRole(user.role, "admin") ? (
            <form action={addTenantMember} className="flex gap-2">
              <input type="hidden" name="tenantId" value={id} />
              <input name="email" type="email" required placeholder="user@example.com" aria-label="User email" className="field" />
              <button type="submit" className="btn btn-sm">
                Limit this user
              </button>
            </form>
          ) : null}
        </Section>
      </PageBody>
    </>
  );
}
