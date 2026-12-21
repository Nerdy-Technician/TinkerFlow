import Link from "next/link";
import { asc } from "drizzle-orm";
import { StepTally } from "@/components/step-tally";
import { Icon, PageBody, PageHeader, StatusBadge, TimeAgo, formatDuration } from "@/components/ui";
import { getScope, workflowVisible } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { errorHint, hintHref } from "@/lib/runs/error-hint";
import { runSource } from "@/lib/runs/sources";
import { countDeadLetter, deadLetter, failedSteps, listRecentRuns, runStatuses } from "@/lib/workflows/queries";

const columns = "md:grid-cols-[minmax(0,1.2fr)_6rem_7rem_7rem_4.5rem_5.5rem_minmax(0,1.3fr)]";

type Params = { status?: string; page?: string; workflow?: string; from?: string; to?: string };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Params> }) {
  const scope = await getScope(await currentUser());
  const { status, page: pageParam, workflow, from, to } = await searchParams;
  const page = Math.max(0, Number(pageParam) || 0);
  const { rows, hasMore } = await listRecentRuns({ status, workflowId: workflow, from, to }, page, scope);
  const workflowRows = (
    await getDb().select({ id: workflows.id, name: workflows.name, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId }).from(workflows).orderBy(asc(workflows.name))
  ).filter((workflow) => workflowVisible(scope, workflow));
  const deadCount = await countDeadLetter(scope);
  const failures = await failedSteps(rows.filter((run) => run.status === "failed").map((run) => run.id));
  const href = (next: Params) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ status, workflow, from, to, ...next, page: next.page })) if (value) query.set(key, value);
    const text = query.toString();
    return `/runs${text ? `?${text}` : ""}`;
  };
  const filtered = Boolean(workflow || from || to);

  return (
    <>
      <PageHeader title="Runs" description="Every workflow run, newest first." />
      <PageBody>
        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
            <nav className="segmented" aria-label="Filter by status">
              {[undefined, ...runStatuses].map((item) => (
                <Link key={item ?? "all"} href={href({ status: item, page: undefined })} data-active={status === item || (!status && !item)}>
                  {item ?? "all"}
                </Link>
              ))}
            </nav>
            <Link
              href={href({ status: status === deadLetter ? undefined : deadLetter, page: undefined })}
              className={`btn btn-sm ${status === deadLetter ? "border-bad/40 text-bad" : deadCount > 0 ? "text-bad" : ""}`}
              title="Failed runs that used up their retries"
            >
              Dead letter{deadCount > 0 ? ` (${deadCount})` : ""}
            </Link>
            <form className="flex flex-wrap items-center gap-2">
              {status ? <input type="hidden" name="status" value={status} /> : null}
              <select name="workflow" defaultValue={workflow ?? ""} aria-label="Workflow" className="field w-auto max-w-56">
                <option value="">Any workflow</option>
                {workflowRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                From
                <input type="date" name="from" defaultValue={from ?? ""} className="field w-auto font-mono !text-xs" />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                To
                <input type="date" name="to" defaultValue={to ?? ""} className="field w-auto font-mono !text-xs" />
              </label>
              <button type="submit" className="btn btn-sm">
                Apply
              </button>
              {filtered ? (
                <Link href={href({ status, workflow: undefined, from: undefined, to: undefined })} className="btn btn-ghost btn-sm">
                  Clear
                </Link>
              ) : null}
            </form>
            <span className="ml-auto font-mono text-xs text-muted">page {page + 1}</span>
          </div>
          <div className={`hidden gap-4 border-b border-line bg-sunken/60 px-4 py-1.5 md:grid ${columns}`}>
            <span className="eyebrow">Workflow</span>
            <span className="eyebrow">Status</span>
            <span className="eyebrow">Trigger</span>
            <span className="eyebrow">Started</span>
            <span className="eyebrow">Duration</span>
            <span className="eyebrow" title="Steps succeeded + skipped = total">
              Steps
            </span>
            <span className="eyebrow">Error</span>
          </div>
          {rows.length === 0 ? <p className="px-4 py-6 text-[13px] text-muted">No runs match.</p> : null}
          <ul>
            {rows.map((run) => {
              const duration = run.startedAt && run.finishedAt ? run.finishedAt.getTime() - run.startedAt.getTime() : null;
              const source = runSource(run.source, run.triggerType);
              const hint = run.status === "failed" ? errorHint(run.error) : null;
              const failed = failures.find((item) => item.runId === run.id);
              const fixHref = hint ? hintHref(hint, { integrationId: failed?.integrationId ?? null, workflowId: run.workflowId }) : null;
              return (
                <li key={run.id} className="group relative border-b border-line last:border-b-0 hover:bg-sunken/50">
                  <div className={`grid items-center gap-2 px-4 py-2 text-[13px] md:gap-4 ${columns}`}>
                    <Link href={`/workflows/${run.workflowId}/runs/${run.id}`} className="truncate font-medium after:absolute after:inset-0 group-hover:text-ember">
                      {run.workflowName}
                    </Link>
                    <span className="flex items-center gap-1.5">
                      <StatusBadge status={run.status} />
                      {run.attempt > 1 ? <span className="font-mono text-[10.5px] text-muted" title={`Attempt ${run.attempt}`}>#{run.attempt}</span> : null}
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5 text-xs" title={run.startedBy ? `Started by ${run.startedBy}` : undefined}>
                      <Icon name={source.icon} className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate">{source.label}</span>
                    </span>
                    <span className="relative z-10 text-xs">
                      <TimeAgo date={run.createdAt} />
                    </span>
                    <span className="font-mono text-xs text-muted">{duration !== null ? formatDuration(duration) : "—"}</span>
                    <StepTally succeeded={run.stepsSucceeded} failed={run.stepsFailed} total={run.stepsTotal} status={run.status} />
                    <span className="min-w-0 text-xs">
                      {run.error ? (
                        <span className="block truncate text-bad" title={run.error}>
                          {failed ? <span className="font-mono">{failed.stepKey}: </span> : null}
                          {run.error}
                        </span>
                      ) : null}
                      {hint ? (
                        <span className="relative z-10 flex min-w-0 items-center gap-1 text-[11px] text-muted">
                          <span className="truncate">{hint.text}</span>
                          {fixHref ? (
                            <Link href={fixHref} className="shrink-0 font-medium text-ember hover:underline">
                              {hint.fix === "credential" ? (failed?.integrationName ? `${failed.integrationName} credential` : "Credentials") : hint.fix === "app" && failed?.integrationName ? failed.integrationName : "Open"}
                            </Link>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-end gap-2 border-t border-line px-3 py-2">
            {page > 0 ? (
              <Link href={href({ page: page - 1 > 0 ? String(page - 1) : undefined })} className="btn btn-sm">
                Newer
              </Link>
            ) : null}
            {hasMore ? (
              <Link href={href({ page: String(page + 1) })} className="btn btn-sm">
                Older
              </Link>
            ) : null}
          </div>
        </section>
      </PageBody>
    </>
  );
}
