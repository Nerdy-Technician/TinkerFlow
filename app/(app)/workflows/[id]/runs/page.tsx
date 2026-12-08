import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { PageBody, PageHeader, StatusBadge, formatDuration, timeAgo } from "@/components/ui";
import { getScope } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { listRuns, runStatuses } from "@/lib/workflows/queries";

const columns = "grid-cols-[6.5rem_9rem_5rem_minmax(0,1fr)]";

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
          <Link href={`/workflows/${id}`} className="btn">
            Open workflow
          </Link>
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
            <span className="eyebrow">Started</span>
            <span className="eyebrow">Duration</span>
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
                    <span className="text-xs" title={run.createdAt.toLocaleString()}>
                      {timeAgo(run.createdAt)}
                      <span className="block font-mono text-[11px] text-muted">{run.createdAt.toLocaleTimeString()}</span>
                    </span>
                    <span className="font-mono text-xs text-muted">{duration !== null ? formatDuration(duration) : "—"}</span>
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
