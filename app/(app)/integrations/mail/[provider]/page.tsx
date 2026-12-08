import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddMailForm } from "@/components/mail-forms";
import { AppMark } from "@/components/app-mark";
import { Notices, PageBody, PageHeader, Section } from "@/components/ui";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { integrations, tenants } from "@/lib/db/schema";
import { mailApp, mailIconSrc, mailSlug } from "@/lib/relays/catalog";

export default async function AddMailAppPage({
  params,
  searchParams,
}: {
  params: Promise<{ provider: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const user = await currentUser();
  const { provider } = await params;
  const preset = mailApp(provider);
  if (!preset) notFound();
  const { error, notice } = await searchParams;
  const canEdit = hasRole(user.role, "editor");
  const db = getDb();
  const existing = await db
    .select({ id: integrations.id, name: integrations.name, baseUrl: integrations.baseUrl })
    .from(integrations)
    .where(eq(integrations.catalogSlug, mailSlug(preset.id)))
    .orderBy(asc(integrations.name));
  const tenantRows = await db.select({ id: tenants.id, name: tenants.name }).from(tenants).orderBy(asc(tenants.name));

  return (
    <>
      <PageHeader
        back={{ href: "/integrations/mail", label: "Mail and webhooks" }}
        lead={<AppMark src={mailIconSrc(preset)} name={preset.name} className="h-9 w-9" />}
        title={preset.name}
        description={<span className="font-mono">{preset.server}</span>}
      />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Section title="Added" description="Each one is its own app. Open it to change the server or replace the secret.">
          {existing.length === 0 ? <p className="hint">None yet.</p> : null}
          <ul className="grid gap-2">
            {existing.map((row) => (
              <li key={row.id}>
                <Link href={`/integrations/${row.id}`} className="flex items-center justify-between gap-2 text-sm hover:text-ember">
                  <span className="truncate font-medium">{row.name}</span>
                  <span className="truncate font-mono text-[11px] text-muted">{row.baseUrl}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        {canEdit ? (
          <Section title="Add another" description={preset.hint}>
            <AddMailForm preset={preset} tenants={tenantRows} />
          </Section>
        ) : (
          <p className="hint">Editors add apps.</p>
        )}
        </div>
      </PageBody>
    </>
  );
}
