import Link from "next/link";
import { asc } from "drizzle-orm";
import { PrintButton } from "@/components/print-button";
import { EmptyState, PageBody, PageHeader } from "@/components/ui";
import { getScope } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { tenants } from "@/lib/db/schema";
import { timeSavedReport } from "@/lib/reports/queries";
import { formatMinutes, parseRange, reportRanges, successRate, type DayPoint } from "@/lib/reports/summary";

type Params = { days?: string; tenant?: string };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Params> }) {
  const scope = await getScope(await currentUser());
  const params = await searchParams;
  const days = parseRange(params.days);
  const allTenants = await getDb().select({ id: tenants.id, name: tenants.name }).from(tenants).orderBy(asc(tenants.name));
  const visibleTenants = scope.all ? allTenants : allTenants.filter((tenant) => scope.tenantIds.includes(tenant.id));
  const tenant = visibleTenants.find((row) => row.id === params.tenant);
  const report = await timeSavedReport({ days, tenantId: tenant?.id, scope });
  const rate = successRate(report.totals.succeeded, report.totals.failed);
  const href = (next: Params) => {
    const query = new URLSearchParams();
    const merged = { days: String(days), tenant: tenant?.id, ...next };
    if (merged.days && merged.days !== "30") query.set("days", merged.days);
    if (merged.tenant) query.set("tenant", merged.tenant);
    const text = query.toString();
    return `/dashboard${text ? `?${text}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title={tenant ? tenant.name : "Dashboard"}
        back={tenant ? { href: href({ tenant: undefined }), label: "All customers" } : undefined}
        description={tenant ? "Runs and time saved for this customer." : "Runs and time saved across every workflow."}
        actions={<PrintButton />}
      />
      <PageBody className="grid content-start gap-4">
        <p className="hidden text-sm print:block">
          {tenant ? `${tenant.name}: ` : ""}last {days} days, to {new Date().toISOString().slice(0, 10)}
        </p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <nav className="segmented" aria-label="Date range">
            {reportRanges.map((range) => (
              <Link key={range} href={href({ days: String(range) })} data-active={range === days}>
                {range} days
              </Link>
            ))}
          </nav>
          {visibleTenants.length > 0 ? (
            <form action="/dashboard" className="flex items-center gap-2">
              {days !== 30 ? <input type="hidden" name="days" value={days} /> : null}
              <select name="tenant" defaultValue={tenant?.id ?? ""} aria-label="Customer" className="field w-auto max-w-56">
                <option value="">All customers</option>
                {visibleTenants.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-sm">
                Show
              </button>
            </form>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile label="Time saved" value={formatMinutes(report.totals.minutes)} detail={`From ${report.totals.succeeded} successful runs`} hero />
          <Tile label="Runs" value={String(report.totals.runs)} detail={`${report.totals.failed} failed`} />
          <Tile label="Success rate" value={rate === null ? "–" : `${rate}%`} detail="Of finished runs" />
          {tenant ? (
            <Tile label="Workflows used" value={String(report.topWorkflows.length)} detail="Ran at least once" />
          ) : (
            <Tile label="Customers covered" value={`${report.byTenant.length} of ${visibleTenants.length}`} detail="Had at least one run" />
          )}
        </div>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Time saved per day</h2>
            <span className="text-xs text-muted">Last {days} days, UTC</span>
          </div>
          <DailyChart points={report.daily} />
        </section>

        <div className="grid gap-4 xl:grid-cols-2">
          <section className="panel overflow-hidden">
            <div className="panel-head">
              <h2 className="panel-title">Top workflows by time saved</h2>
            </div>
            {report.topWorkflows.length === 0 ? (
              <p className="p-4 text-[13px] text-muted">No runs in this range.</p>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="bg-sunken/60 text-left text-xs text-muted">
                  <tr>
                    <th className="px-4 py-1.5 font-medium">Workflow</th>
                    <th className="px-4 py-1.5 text-right font-medium">Runs</th>
                    <th className="px-4 py-1.5 text-right font-medium">Success</th>
                    <th className="px-4 py-1.5 text-right font-medium">Time saved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.topWorkflows.map((row) => (
                    <tr key={row.id}>
                      <td className="max-w-0 truncate px-4 py-2">
                        <Link href={`/workflows/${row.id}`} className="hover:text-ember">
                          {row.name}
                        </Link>
                        {row.minutesPerRun === 0 ? (
                          <Link href={`/workflows/${row.id}`} className="ml-2 text-xs text-warn hover:underline">
                            Set minutes saved
                          </Link>
                        ) : null}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">{row.runs}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatRate(successRate(row.succeeded, row.failed))}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(row.minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {tenant ? null : (
            <section className="panel overflow-hidden">
              <div className="panel-head">
                <h2 className="panel-title">Customers</h2>
              </div>
              {report.byTenant.length === 0 ? (
                <div className="p-4">
                  <EmptyState title="No customer runs yet">
                    Runs show here once a workflow runs for a tenant. Set a workflow to run for one tenant, or once for each.
                  </EmptyState>
                </div>
              ) : (
                <table className="w-full text-[13px]">
                  <thead className="bg-sunken/60 text-left text-xs text-muted">
                    <tr>
                      <th className="px-4 py-1.5 font-medium">Customer</th>
                      <th className="px-4 py-1.5 text-right font-medium">Runs</th>
                      <th className="px-4 py-1.5 text-right font-medium">Success</th>
                      <th className="px-4 py-1.5 text-right font-medium">Time saved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {report.byTenant.map((row) => (
                      <tr key={row.id}>
                        <td className="max-w-0 truncate px-4 py-2">
                          <Link href={href({ tenant: row.id })} className="hover:text-ember">
                            {row.name}
                          </Link>
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{row.runs}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatRate(successRate(row.succeeded, row.failed))}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatMinutes(row.minutes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </div>
        <p className="hint">
          Time saved counts each successful run at the minutes its workflow had when the run finished. Set minutes saved in a workflow&apos;s settings.
        </p>
      </PageBody>
    </>
  );
}

const formatRate = (rate: number | null) => (rate === null ? "–" : `${rate}%`);

function Tile({ label, value, detail, hero }: { label: string; value: string; detail: string; hero?: boolean }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${hero ? "text-3xl text-ember" : "text-2xl"}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{detail}</p>
    </div>
  );
}

// One bar per day. Each bar carries its own hover tooltip, and a table repeats the data for screen readers.
function DailyChart({ points }: { points: DayPoint[] }) {
  const max = Math.max(...points.map((point) => point.minutes));
  if (max === 0) {
    return <p className="px-4 py-10 text-center text-[13px] text-muted">No time saved in this range yet. Set minutes saved on a workflow and it counts from its next successful run.</p>;
  }
  const label = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const tickEvery = Math.ceil(points.length / 7);
  return (
    <div className="px-4 pt-4 pb-3">
      <div className="relative h-40" aria-hidden>
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
        <span className="absolute -top-2 right-0 bg-surface pl-1 font-mono text-[10px] text-muted">{formatMinutes(max)}</span>
        <div className="absolute inset-0 flex items-end gap-[2px] border-b border-line-strong">
          {points.map((point) => (
            <div key={point.day} className="group relative flex h-full flex-1 items-end">
              <div
                className="w-full rounded-t-[4px] bg-ember/85 transition-colors group-hover:bg-ember"
                style={{ height: point.minutes > 0 ? `max(${(point.minutes / max) * 100}%, 2px)` : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-line bg-surface px-2 py-1 text-[11px] whitespace-nowrap shadow-sm group-hover:block">
                <p className="font-medium">{label(point.day)}</p>
                <p className="text-muted">
                  {formatMinutes(point.minutes)} saved, {point.runs} {point.runs === 1 ? "run" : "runs"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex gap-[2px]" aria-hidden>
        {points.map((point, index) => (
          <span key={point.day} className="flex-1 truncate text-center font-mono text-[10px] text-muted">
            {index % tickEvery === 0 ? label(point.day) : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Time saved per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Time saved</th>
            <th>Runs</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.day}>
              <td>{point.day}</td>
              <td>{formatMinutes(point.minutes)}</td>
              <td>{point.runs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
