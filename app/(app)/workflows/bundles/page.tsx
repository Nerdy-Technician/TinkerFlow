import Link from "next/link";
import { inArray, isNotNull, sql } from "drizzle-orm";
import { Notices, PageBody, PageHeader, Pill } from "@/components/ui";
import { installBundle } from "@/lib/actions/bundles";
import { bundles } from "@/lib/bundles/catalog";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { integrations, variables, workflows } from "@/lib/db/schema";
import { catalog } from "@/lib/store/catalog";
import { triggerLabel } from "@/components/editor/catalog";

export default async function BundlesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await currentUser();
  const { error } = await searchParams;
  const db = getDb();
  const appSlugs = [...new Set(bundles.flatMap((bundle) => bundle.apps))];
  const installedApps = new Set(
    (await db.select({ slug: integrations.catalogSlug }).from(integrations).where(inArray(integrations.catalogSlug, appSlugs))).map((row) => row.slug),
  );
  const setVariables = new Set((await db.select({ name: variables.name }).from(variables).where(isNotNull(variables.name))).map((row) => row.name));
  const installCounts = new Map(
    (
      await db
        .select({ tag: sql<string>`tag`, count: sql<number>`count(*)::int` })
        .from(sql`${workflows}, jsonb_array_elements_text(${workflows.tags}) as tag`)
        .where(sql`tag like 'bundle:%'`)
        .groupBy(sql`tag`)
    ).map((row) => [row.tag.slice("bundle:".length), row.count]),
  );
  const appName = (slug: string) => catalog.find((app) => app.slug === slug)?.name ?? slug;
  const canInstall = hasRole(user.role, "editor");

  return (
    <>
      <PageHeader
        back={{ href: "/workflows", label: "Workflows" }}
        title="Bundles"
        description="Ready-made workflows for common MSP jobs. Each installs into its own folder as a draft you can review before publishing."
      />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} />
        <div className="grid gap-4 xl:grid-cols-2">
          {bundles.map((bundle) => {
            const missing = bundle.apps.filter((app) => !installedApps.has(app));
            const installs = installCounts.get(bundle.slug) ?? 0;
            return (
              <section key={bundle.slug} className="panel flex flex-col">
                <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
                  <div className="min-w-0">
                    <h2 className="panel-title">{bundle.name}</h2>
                    <p className="hint mt-0.5">{bundle.summary}</p>
                  </div>
                  {installs > 0 ? <Pill tone="ok">installed</Pill> : null}
                </div>
                <div className="grid flex-1 gap-3 px-4 py-3 text-[13px]">
                  <div>
                    <p className="label mb-1">Adds</p>
                    <ul className="grid gap-0.5">
                      {bundle.workflows.map((workflow) => (
                        <li key={workflow.name} className="flex items-center justify-between gap-2">
                          <span className="truncate">{workflow.name}</span>
                          <span className="shrink-0 text-xs text-muted">
                            {triggerLabel(workflow.triggerType)}
                            {workflow.minutesSaved ? `, saves ${workflow.minutesSaved} min a run` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="label mb-1">Needs these apps</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {bundle.apps.map((app) => (
                        <li key={app}>
                          {installedApps.has(app) ? (
                            <Pill tone="ok">✓ {appName(app)}</Pill>
                          ) : (
                            <Link href="/integrations/store" className="inline-flex h-5 items-center rounded border border-warn/30 bg-warn/10 px-1.5 font-mono text-[10.5px] text-warn hover:underline">
                              Install {appName(app)}
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {bundle.variables.length > 0 ? (
                    <div>
                      <p className="label mb-1">Variables to set</p>
                      <ul className="grid gap-1">
                        {bundle.variables.map((variable) => (
                          <li key={variable.name} className="text-xs">
                            <span className={`font-mono ${setVariables.has(variable.name) ? "text-ok" : "text-warn"}`}>
                              {setVariables.has(variable.name) ? "✓ " : ""}
                              {variable.name}
                              {variable.secret ? " (secret)" : ""}
                            </span>
                            <span className="text-muted"> {variable.why}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div>
                    <p className="label mb-1">After installing</p>
                    <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">
                      {bundle.afterInstall.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-line bg-sunken/40 px-4 py-2.5">
                  {missing.length > 0 ? <span className="mr-auto text-xs text-warn">Install the apps above first.</span> : null}
                  {bundle.variables.some((variable) => !setVariables.has(variable.name)) ? (
                    <Link href="/settings/variables" className="btn btn-sm">
                      Set variables
                    </Link>
                  ) : null}
                  {canInstall ? (
                    <form action={installBundle.bind(null, bundle.slug)}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={missing.length > 0}>
                        {installs > 0 ? "Install another copy" : "Install"}
                      </button>
                    </form>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      </PageBody>
    </>
  );
}
