import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState, Notices, PageBody, PageHeader, Section, TimeAgo } from "@/components/ui";
import { addDataRecord, clearDataRecords, deleteDataRecords, saveDataRecord } from "@/lib/actions/data";
import { hasRole } from "@/lib/auth/roles";
import { getScope, tenantFilter } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { dataRecords, tenants } from "@/lib/db/schema";

const pageSize = 50;

export default async function DataPage({ searchParams }: { searchParams: Promise<{ q?: string; tenant?: string; page?: string; error?: string; notice?: string }> }) {
  const user = await currentUser();
  const scope = await getScope(user);
  const canEdit = hasRole(user.role, "editor");
  const { q, tenant = "", page: pageParam, error, notice } = await searchParams;
  const page = Math.max(0, Number(pageParam) || 0);
  const needle = (q ?? "").trim();
  const db = getDb();
  const tenantRows = (await db.select({ id: tenants.id, name: tenants.name }).from(tenants).orderBy(asc(tenants.name))).filter((row) => scope.all || scope.tenantIds.includes(row.id));
  const where = and(
    tenant === "none" ? isNull(dataRecords.tenantId) : tenant ? eq(dataRecords.tenantId, tenant) : undefined,
    needle ? sql`${dataRecords.key} ilike ${`%${needle.replace(/[%_\\]/g, "\\$&")}%`}` : undefined,
    tenantFilter(scope, dataRecords.tenantId),
  );
  const rows = await db
    .select({ id: dataRecords.id, key: dataRecords.key, value: dataRecords.value, tenantId: dataRecords.tenantId, updatedAt: dataRecords.updatedAt, size: sql<number>`length(${dataRecords.value}::text)` })
    .from(dataRecords)
    .where(where)
    .orderBy(asc(dataRecords.key))
    .limit(pageSize + 1)
    .offset(page * pageSize);
  const [{ total } = { total: 0 }] = await db.select({ total: sql<number>`count(*)::int` }).from(dataRecords).where(where);
  const tenantName = (id: string | null) => (id ? (tenantRows.find((row) => row.id === id)?.name ?? "Unknown tenant") : "Instance");
  const href = (next: Record<string, string | number | undefined>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ q: needle, tenant, ...next })) if (value) query.set(key, String(value));
    const text = query.toString();
    return `/data${text ? `?${text}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Data store" description="What Store steps keep between runs. Keys are per tenant; runs without a tenant share the instance keys." />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        <section className="panel overflow-hidden">
          <form className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
            <input name="q" defaultValue={needle} placeholder="Search keys" aria-label="Search keys" className="field max-w-64 font-mono" />
            {tenantRows.length > 0 ? (
              <select name="tenant" defaultValue={tenant} aria-label="Tenant" className="field w-auto">
                <option value="">All tenants</option>
                <option value="none">Instance only</option>
                {tenantRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            ) : null}
            <button type="submit" className="btn btn-sm">
              Filter
            </button>
            <span className="ml-auto font-mono text-xs text-muted">{total} records</span>
          </form>
          {rows.length === 0 ? (
            <div className="p-4">
              <EmptyState title={needle || tenant ? "No records match" : "The data store is empty"}>
                A Store step with op set writes a key here, and get reads it back in a later run. Use it to remember the last ticket seen, a cursor, or a count.
              </EmptyState>
            </div>
          ) : (
            <form action={deleteDataRecords} id="data-delete" />
          )}
          <ul>
            {rows.slice(0, pageSize).map((row) => {
              const json = JSON.stringify(row.value, null, 2);
              return (
                <li key={row.id} className="border-b border-line last:border-b-0">
                  <details className="group">
                    <summary className="grid cursor-pointer list-none grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 text-[13px] hover:bg-sunken/50 md:grid-cols-[1.25rem_minmax(0,1.2fr)_minmax(0,1.5fr)_8rem_6rem]">
                      {canEdit ? <input type="checkbox" form="data-delete" name="id" value={row.id} aria-label={`Select ${row.key}`} className="accent-[var(--ember)]" /> : <span />}
                      <span className="min-w-0">
                        <code className="block truncate font-mono text-[12.5px]">{row.key}</code>
                        {tenantRows.length > 0 ? <span className="block truncate text-[11px] text-muted">{tenantName(row.tenantId)}</span> : null}
                      </span>
                      <code className="hidden truncate font-mono text-[11.5px] text-muted md:block">{JSON.stringify(row.value)}</code>
                      <span className="hidden text-xs text-muted md:block">
                        <TimeAgo date={row.updatedAt} />
                      </span>
                      <span className="text-right font-mono text-[11px] text-muted">{row.size} B</span>
                    </summary>
                    <div className="border-t border-line bg-sunken/40 px-4 py-3">
                      {canEdit ? (
                        <form action={saveDataRecord} className="grid gap-2">
                          <input type="hidden" name="id" value={row.id} />
                          <textarea name="value" defaultValue={json} aria-label={`Value of ${row.key}`} rows={Math.min(14, json.split("\n").length + 1)} className="field font-mono !text-xs" />
                          <div className="flex justify-end">
                            <button type="submit" className="btn btn-sm btn-primary">
                              Save value
                            </button>
                          </div>
                        </form>
                      ) : (
                        <pre className="overflow-auto font-mono text-xs">{json}</pre>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          {rows.length > 0 ? (
            <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
              {canEdit ? (
                <ConfirmButton message="Delete the selected records?" className="btn btn-sm" form="data-delete">
                  Delete selected
                </ConfirmButton>
              ) : (
                <span />
              )}
              <span className="flex gap-2">
                {page > 0 ? (
                  <a href={href({ page: page - 1 })} className="btn btn-sm">
                    Previous
                  </a>
                ) : null}
                {rows.length > pageSize ? (
                  <a href={href({ page: page + 1 })} className="btn btn-sm">
                    Next
                  </a>
                ) : null}
              </span>
            </div>
          ) : null}
        </section>

        {canEdit ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Add a record" description="Values are JSON. Wrap text in quotes.">
              <form action={addDataRecord} className="grid gap-2">
                <div className="flex gap-2">
                  <input name="key" required placeholder="seen.ticket" aria-label="Key" className="field font-mono" />
                  {tenantRows.length > 0 ? (
                    <select name="tenantId" aria-label="Tenant" className="field w-auto">
                      {scope.all || !scope.strict ? <option value="">Instance</option> : null}
                      {tenantRows.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                <textarea name="value" placeholder='"hello" or {"count": 1}' aria-label="Value" rows={3} className="field font-mono !text-xs" />
                <div className="flex justify-end">
                  <button type="submit" className="btn btn-sm">
                    Add
                  </button>
                </div>
              </form>
            </Section>
            <Section title="Clear records" description="Deletes every record that starts with the prefix. Leave it blank to clear them all.">
              <form action={clearDataRecords} className="grid gap-2">
                <div className="flex gap-2">
                  <input name="prefix" placeholder="Key prefix, e.g. seen." aria-label="Key prefix" className="field font-mono" />
                  {tenantRows.length > 0 ? (
                    <select name="tenant" aria-label="Tenant" className="field w-auto" defaultValue={tenant}>
                      <option value="">All tenants</option>
                      <option value="none">Instance only</option>
                      {tenantRows.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                <div className="flex justify-end">
                  <ConfirmButton message="Clear these records? Workflows that read them will start from empty." className="btn btn-danger btn-sm">
                    Clear
                  </ConfirmButton>
                </div>
              </form>
            </Section>
          </div>
        ) : null}
      </PageBody>
    </>
  );
}
