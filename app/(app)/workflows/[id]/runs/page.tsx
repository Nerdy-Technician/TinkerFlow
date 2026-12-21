import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { StepTally } from "@/components/step-tally";
import { Icon, PageBody, PageHeader, StatusBadge, formatDuration, TimeAgo } from "@/components/ui";
import { getScope } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { runSource } from "@/lib/runs/sources";
import { listRuns, runStatuses } from "@/lib/workflows/queries";

const columns = "grid-cols-[6.5rem_7rem_9rem_5rem_5.5rem_minmax(0,1fr)]";

export default async function RunsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const scope = await getScope(await currentUser());
  const { id } = await params;
  const { status, page: pageParam } = await searchParams;
  const [workflow] = await getDb().select().from(workflows).where(eq(workflows.id, id));
  if (!workflow) notFound();
  const page = Math.max(0, Number(pageParam) || 0);
  const { rows, hasMore } = await listRuns(id, status, page, scope);
  const href = (next: { status?: string; page?: number }) => {
    const query = new URLSearchParams();
    if (next.status) query.set("status", next.status);
    if (next.page) query.set("page", String(next.page));
    const text = query.toString();
    return `/workflows/${id}/runs${text ? `?${text}` : ""}`;
  };

  return (
    <>
      <PageHeader
        back={{ href: `/workflows/${id}`, label: workflow.name }}
        title="Runs"
        actions={
          <>
            <Link href={`/workflows/${id}/tests`} className="btn">
              Tests
            </Link>
            <Link href={`/workflows/${id}`} className="btn">
              Open workflow
            </Link>
          </>
        }
      />
      <PageBody>
        <section className="panel overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <nav className="segmented" aria-label="Filter by status">
              {[undefined, ...runStatuses].map((item) => (
                <Link key={item ?? "all"} href={href({ status: item })} data-active={status === item || (!status && !item)}>
                  {item ?? "all"}
                </Link>
              ))}
            </nav>
            <span className="ml-auto font-mono text-xs text-muted">page {page + 1}</span>
          </div>
          <div className={`grid gap-4 border-b border-line bg-sunken/60 px-4 py-1.5 ${columns}`}>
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
              return (
                <li key={run.id} className="border-b border-line last:border-b-0">
                  <Link href={`/workflows/${id}/runs/${run.id}`} className={`grid items-center gap-4 px-4 py-2 text-[13px] hover:bg-sunken/50 ${columns}`}>
                    <StatusBadge status={run.status} />
                    <span className="flex min-w-0 items-center gap-1.5 text-xs" title={run.startedBy ? `Started by ${run.startedBy}` : undefined}>
                      <Icon name={runSource(run.source, workflow.triggerType).icon} className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate">{runSource(run.source, workflow.triggerType).label}</span>
                    </span>
                    <span className="text-xs">
                      <TimeAgo date={run.createdAt} />
                      <span className="block font-mono text-[11px] text-muted">{run.createdAt.toLocaleTimeString()}</span>
                    </span>
                    <span className="font-mono text-xs text-muted">{duration !== null ? formatDuration(duration) : "—"}</span>
                    <StepTally succeeded={run.stepsSucceeded} failed={run.stepsFailed} total={run.stepsTotal} status={run.status} />
                    <span className="truncate text-xs text-bad">{run.error ?? ""}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {page > 0 || hasMore ? (
            <div className="flex justify-between border-t border-line px-3 py-2">
              {page > 0 ? (
                <Link className="btn btn-sm" href={href({ status, page: page - 1 })}>
                  Newer
                </Link>
              ) : (
                <span />
              )}
              {hasMore ? (
                <Link className="btn btn-sm" href={href({ status, page: page + 1 })}>
                  Older
                </Link>
              ) : null}
            </div>
          ) : null}
        </section>
      </PageBody>
    </>
  );
}
