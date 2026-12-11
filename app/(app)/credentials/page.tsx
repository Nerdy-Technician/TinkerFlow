import { eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { AppMark } from "@/components/app-mark";
import { EmptyState, PageBody, PageHeader, Pill } from "@/components/ui";
import { getScope, workflowVisible } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { authLabels } from "@/lib/credentials/labels";
import { credentialKey, credentialUsage } from "@/lib/credentials/usage";
import { getDb } from "@/lib/db/client";
import { credentials, integrations, operations, tenants, workflowSteps, workflows } from "@/lib/db/schema";
import { appIconSrc } from "@/lib/icons/src";

type Row = {
  key: string;
  name: string;
  kind: string;
  app: { id: string; name: string; iconSrc: string | null } | null;
  tenant: string | null;
  saved: boolean;
  href: string;
};

export default async function CredentialsPage({ searchParams }: { searchParams: Promise<{ q?: string; unused?: string }> }) {
  const user = await currentUser();
  const scope = await getScope(user);
  const { q, unused } = await searchParams;
  const db = getDb();
  const apps = await db
    .select({
      id: integrations.id,
      name: integrations.name,
      authType: integrations.authType,
      iconUrl: integrations.iconUrl,
      hasUpload: sql<boolean>`${integrations.iconBytes} is not null`,
      hasSecret: sql<boolean>`${integrations.secretCiphertext} is not null`,
    })
    .from(integrations);
  const extras = await db
    .select({ id: credentials.id, name: credentials.name, authType: credentials.authType, integrationId: credentials.integrationId, tenantId: credentials.tenantId, saved: sql<boolean>`${credentials.secretCiphertext} is not null` })
    .from(credentials)
    .where(scope.all ? undefined : scope.tenantIds.length > 0 ? inArray(credentials.tenantId, scope.tenantIds) : sql`false`);
  const tenantRows = await db.select({ id: tenants.id, name: tenants.name }).from(tenants);
  // Only count and name workflows this user can see, so tenant-limited staff don't learn other tenants' workflows.
  const workflowRows = (
    await db.select({ id: workflows.id, name: workflows.name, imapCredentialId: workflows.imapCredentialId, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId }).from(workflows)
  ).filter((workflow) => workflowVisible(scope, workflow));
  const visibleIds = new Set(workflowRows.map((workflow) => workflow.id));
  const stepRows = (
    await db
      .select({ workflowId: workflowSteps.workflowId, integrationId: operations.integrationId, credentialId: workflowSteps.credentialId, config: workflowSteps.config })
      .from(workflowSteps)
      .leftJoin(operations, eq(operations.id, workflowSteps.operationId))
  ).filter((step) => visibleIds.has(step.workflowId));
  const usage = credentialUsage(stepRows, workflowRows);
  const names = new Map(workflowRows.map((workflow) => [workflow.id, workflow.name]));
  const appById = new Map(apps.map((app) => [app.id, { id: app.id, name: app.name, iconSrc: appIconSrc({ id: app.id, iconUrl: app.iconUrl, hasUpload: app.hasUpload }) }]));

  const rows: Row[] = [
    ...apps
      .filter((app) => app.authType !== "none")
      .map((app) => ({
        key: credentialKey("app", app.id),
        name: `${app.name} default`,
        kind: authLabels[app.authType] ?? app.authType,
        app: appById.get(app.id) ?? null,
        tenant: null,
        saved: app.hasSecret,
        href: `/integrations/${app.id}#credentials`,
      })),
    ...extras.map((credential) => ({
      key: credentialKey("extra", credential.id),
      name: credential.name,
      kind: authLabels[credential.authType] ?? credential.authType,
      app: credential.integrationId ? (appById.get(credential.integrationId) ?? null) : null,
      tenant: tenantRows.find((tenant) => tenant.id === credential.tenantId)?.name ?? null,
      saved: credential.saved,
      href: credential.integrationId ? `/integrations/${credential.integrationId}#credentials` : "/integrations/mail",
    })),
  ].sort((left, right) => (left.app?.name ?? "").localeCompare(right.app?.name ?? "") || left.name.localeCompare(right.name));

  const needle = (q ?? "").trim().toLowerCase();
  const shown = rows.filter((row) => {
    if (unused === "1" && (usage.get(row.key)?.size ?? 0) > 0) return false;
    return !needle || `${row.name} ${row.kind} ${row.app?.name ?? ""} ${row.tenant ?? ""}`.toLowerCase().includes(needle);
  });
  const unusedCount = rows.filter((row) => (usage.get(row.key)?.size ?? 0) === 0).length;

  return (
    <>
      <PageHeader title="Credentials" description="Every credential, the app it belongs to, and the workflows that use it. Secrets are never shown." />
      <PageBody>
        {rows.length === 0 ? (
          <EmptyState title="No credentials yet" action={<Link href="/integrations" className="btn">Open integrations</Link>}>
            Credentials live on each app. Add one from the app&apos;s page.
          </EmptyState>
        ) : (
          <section className="panel overflow-hidden">
            <form className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
              <input name="q" defaultValue={q ?? ""} placeholder="Search credentials" aria-label="Search credentials" className="field max-w-64" />
              <label className="flex items-center gap-1.5 text-[13px]">
                <input type="checkbox" name="unused" value="1" defaultChecked={unused === "1"} className="accent-[var(--ember)]" />
                Unused only{unusedCount > 0 ? ` · ${unusedCount}` : ""}
              </label>
              <button type="submit" className="btn btn-sm">
                Filter
              </button>
              <span className="ml-auto font-mono text-xs text-muted">
                {shown.length} / {rows.length}
              </span>
            </form>
            <div className="hidden grid-cols-[minmax(0,1.4fr)_8rem_8rem_minmax(0,1fr)] gap-4 border-b border-line bg-sunken/60 px-4 py-1.5 md:grid">
              <span className="eyebrow">Credential</span>
              <span className="eyebrow">Type</span>
              <span className="eyebrow">Tenant</span>
              <span className="eyebrow">Used by</span>
            </div>
            {shown.length === 0 ? <p className="px-4 py-6 text-[13px] text-muted">No credentials match.</p> : null}
            <ul>
              {shown.map((row) => {
                const used = [...(usage.get(row.key) ?? [])];
                return (
                  <li key={row.key} className="grid items-center gap-2 border-b border-line px-4 py-2 text-[13px] last:border-b-0 md:grid-cols-[minmax(0,1.4fr)_8rem_8rem_minmax(0,1fr)] md:gap-4">
                    <Link href={row.href} className="flex min-w-0 items-center gap-2.5 hover:text-ember">
                      {row.app ? <AppMark src={row.app.iconSrc} name={row.app.name} className="h-6 w-6" /> : null}
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{row.name}</span>
                        <span className="block truncate text-[11px] text-muted">{row.app?.name ?? "Mail and webhooks"}</span>
                      </span>
                    </Link>
                    <span className="flex items-center gap-1.5">
                      <Pill tone={row.saved ? "muted" : "warn"}>{row.kind}</Pill>
                      {row.saved ? null : <span className="text-[11px] text-warn">empty</span>}
                    </span>
                    <span className="truncate text-xs text-muted">{row.tenant ?? "All"}</span>
                    {used.length === 0 ? (
                      <span className="text-xs text-muted">Not used</span>
                    ) : (
                      <details className="min-w-0 text-xs">
                        <summary className="cursor-pointer">
                          {used.length} workflow{used.length === 1 ? "" : "s"}
                        </summary>
                        <ul className="mt-1 grid gap-0.5">
                          {used.map((id) => (
                            <li key={id}>
                              <Link href={`/workflows/${id}`} className="truncate text-muted hover:text-ember">
                                {names.get(id) ?? id}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </PageBody>
    </>
  );
}
