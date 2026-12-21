import { asc, desc, inArray } from "drizzle-orm";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { EmptyState, Icon, Notices, PageBody, PageHeader, Pill, Section, TimeAgo } from "@/components/ui";
import { addAlertRoute, createInboxToken, deleteAlertRoute, moveAlertRoute, setAlertFallback, toggleAlertRoute } from "@/lib/actions/alerts";
import { asTemplate } from "@/lib/alerts/route";
import { hasRole } from "@/lib/auth/roles";
import { getScope } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { alertEvents, alertRoutes, tenants, workflows } from "@/lib/db/schema";
import { conditionOperators } from "@/lib/runner/condition";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

const opLabels: Record<string, string> = { equals: "equals", not_equals: "doesn't equal", contains: "contains", exists: "is present", not_exists: "is missing", gt: "is more than", lt: "is less than" };

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const user = await currentUser();
  const { notice, error } = await searchParams;
  const canManage = hasRole(user.role, "editor") && (await getScope(user)).all;
  const settings = await getSettings();
  const db = getDb();
  const routes = await db.select().from(alertRoutes).orderBy(asc(alertRoutes.position), asc(alertRoutes.createdAt));
  const workflowRows = await db.select({ id: workflows.id, name: workflows.name, tenantMode: workflows.tenantMode }).from(workflows).orderBy(asc(workflows.name));
  const workflowName = new Map(workflowRows.map((row) => [row.id, row.name]));
  const events = canManage ? await db.select().from(alertEvents).orderBy(desc(alertEvents.receivedAt)).limit(40) : [];
  const tenantIds = [...new Set(events.map((event) => event.tenantId).filter((id): id is string => Boolean(id)))];
  const tenantName = new Map((tenantIds.length > 0 ? await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(inArray(tenants.id, tenantIds)) : []).map((row) => [row.id, row.name]));
  const address = settings.alertInboxToken ? `${resolvePublicUrl(settings.publicUrl)}/api/alerts/${settings.alertInboxToken}` : "";

  if (!canManage) {
    return (
      <>
        <PageHeader title="Alert inbox" />
        <PageBody>
          <EmptyState title="Managed by your admins">The alert inbox routes alerts for every customer, so only staff who aren&apos;t limited to tenants can see and change it.</EmptyState>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Alert inbox" description="One address for every monitoring tool. Routes, top to bottom, decide which workflow each alert starts and for which customer." />
      <PageBody className="grid content-start gap-4">
        <div className="grid max-w-5xl gap-4">
          <Notices error={error} notice={notice} />
          <Section
            title="Inbox address"
            description="Point webhooks from your RMM, monitoring or security tools here. Add ?source=name to tell them apart. JSON bodies are routed as they are; anything else arrives as text."
            actions={
              <form action={createInboxToken}>
                {address ? (
                  <ConfirmButton message="Make a new address? Tools using the current one will stop delivering." className="btn btn-sm">
                    New address
                  </ConfirmButton>
                ) : (
                  <button type="submit" className="btn btn-primary btn-sm">
                    Create address
                  </button>
                )}
              </form>
            }
          >
            {address ? (
              <div className="flex items-center gap-2">
                <code className="code min-w-0 flex-1 truncate !py-1.5">{address}</code>
                <CopyButton text={address} label="Copy" />
              </div>
            ) : (
              <p className="text-[13px] text-muted">No address yet. Create one to start receiving alerts.</p>
            )}
          </Section>

          <Section title="Routes" description="The first enabled route that matches starts its workflow. A route with no field matches everything, so keep catch-alls at the bottom." flush>
            {routes.length === 0 ? (
              <p className="px-4 py-3 text-[13px] text-muted">No routes yet.</p>
            ) : (
              <ol className="divide-y divide-line">
                {routes.map((route, index) => (
                  <li key={route.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13px] ${route.enabled ? "" : "opacity-55"}`}>
                    <span className="w-5 font-mono text-xs text-muted">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{route.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {route.field ? (
                          <>
                            When <span className="font-mono">{route.field}</span> {opLabels[route.op] ?? route.op}
                            {route.op === "exists" || route.op === "not_exists" ? "" : <span className="font-mono"> {route.value || '""'}</span>}
                          </>
                        ) : (
                          "Every alert"
                        )}
                        {" → "}
                        {workflowName.get(route.workflowId) ?? "a deleted workflow"}
                        {route.tenantField ? (
                          <>
                            , customer from <span className="font-mono">{route.tenantField}</span>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      <form action={moveAlertRoute.bind(null, route.id, "up")}>
                        <button type="submit" className="btn btn-ghost btn-sm" disabled={index === 0} aria-label={`Move ${route.name} up`}>
                          ↑
                        </button>
                      </form>
                      <form action={moveAlertRoute.bind(null, route.id, "down")}>
                        <button type="submit" className="btn btn-ghost btn-sm" disabled={index === routes.length - 1} aria-label={`Move ${route.name} down`}>
                          ↓
                        </button>
                      </form>
                      <form action={toggleAlertRoute.bind(null, route.id, !route.enabled)}>
                        <button type="submit" className="btn btn-ghost btn-sm">
                          {route.enabled ? "Turn off" : "Turn on"}
                        </button>
                      </form>
                      <form action={deleteAlertRoute.bind(null, route.id)}>
                        <ConfirmButton message={`Delete the route ${route.name}?`} className="btn btn-ghost btn-sm text-bad">
                          Delete
                        </ConfirmButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <form action={addAlertRoute} className="grid gap-2 border-t border-line bg-sunken/40 p-4 md:grid-cols-6">
              <input name="name" required placeholder="Route name, e.g. Critical disk" aria-label="Route name" className="field md:col-span-2" />
              <input name="field" placeholder="Field, e.g. severity" aria-label="Field to check" className="field font-mono md:col-span-2" />
              <select name="op" aria-label="Comparison" className="field">
                {conditionOperators.map((op) => (
                  <option key={op} value={op}>
                    {opLabels[op]}
                  </option>
                ))}
              </select>
              <input name="value" placeholder="Value" aria-label="Value" className="field font-mono" />
              <select name="workflowId" required aria-label="Workflow to start" defaultValue="" className="field md:col-span-3">
                <option value="" disabled>
                  Start this workflow…
                </option>
                {workflowRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                    {row.tenantMode === "none" ? "" : " (per tenant)"}
                  </option>
                ))}
              </select>
              <input name="tenantField" placeholder="Customer field (optional), e.g. client.name" aria-label="Customer field" className="field font-mono md:col-span-2" />
              <button type="submit" className="btn btn-primary btn-sm self-center">
                Add route
              </button>
              <p className="hint md:col-span-6">
                Fields are paths into the alert (severity, data.host) or full expressions with filters. A customer field is matched against tenant slugs and names; it only applies to workflows that run per tenant.
              </p>
            </form>
          </Section>

          <Section title="When nothing matches">
            <form action={setAlertFallback} className="flex flex-wrap gap-2">
              <select name="workflowId" aria-label="Fallback workflow" defaultValue={settings.alertFallbackWorkflowId} className="field max-w-md">
                <option value="">Only log it</option>
                {workflowRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    Start {row.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-sm">
                Save
              </button>
            </form>
          </Section>

          <Section title="Recent alerts" description="The last 40 that arrived, with where each one went." flush>
            {events.length === 0 ? (
              <p className="px-4 py-3 text-[13px] text-muted">Nothing has arrived yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {events.map((event) => {
                  const runIds = Array.isArray(event.runIds) ? (event.runIds as string[]) : [];
                  const runWorkflow = routes.find((route) => route.id === event.routeId)?.workflowId ?? (event.routeName === "Fallback" ? settings.alertFallbackWorkflowId : "");
                  return (
                    <li key={event.id}>
                      <details className="group">
                        <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[13px]">
                          <Icon name="back" className="h-3 w-3 -rotate-180 text-muted group-open:-rotate-90" />
                          <TimeAgo date={event.receivedAt} className="text-xs" />
                          {event.source ? <Pill>{event.source}</Pill> : null}
                          {event.routeName ? <span className="font-medium">{event.routeName}</span> : <span className="text-warn">Not routed</span>}
                          {event.tenantId ? <span className="text-xs text-muted">for {tenantName.get(event.tenantId) ?? "a tenant"}</span> : null}
                          {runIds.length > 0 ? <span className="text-xs text-ok">{runIds.length === 1 ? "started a run" : `started ${runIds.length} runs`}</span> : null}
                          {event.note ? <span className="text-xs text-warn">{event.note}</span> : null}
                        </summary>
                        <div className="grid gap-2 px-4 pb-3">
                          <pre className="code max-h-64 !text-[11px]">{JSON.stringify(event.payload, null, 2).slice(0, 6000)}</pre>
                          {runIds.length > 0 && runWorkflow ? (
                            <div className="flex flex-wrap gap-2">
                              {runIds.map((runId) => (
                                <Link key={runId} href={`/workflows/${runWorkflow}/runs/${runId}`} className="font-mono text-xs text-ember hover:underline">
                                  {runId.slice(0, 8)}
                                </Link>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
          <p className="hint">
            Testing a field? Expressions like <span className="font-mono">{asTemplate("severity")}</span> work here, the same as in workflows.
          </p>
        </div>
      </PageBody>
    </>
  );
}
