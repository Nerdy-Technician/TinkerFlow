import Link from "next/link";
import { EmptyState, Notices, PageBody, PageHeader, Pill, TimeAgo } from "@/components/ui";
import { decideTask } from "@/lib/actions/approvals";
import { getScope } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { assignedTo, mayDecideTask, pendingTasks, recentDecisions } from "@/lib/tasks/queries";
import type { ProposedCall } from "@/lib/runner/agent";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ show?: string; notice?: string; error?: string }> }) {
  const user = await currentUser();
  const scope = await getScope(user);
  const { show, notice, error } = await searchParams;
  const all = await pendingTasks(scope);
  const mine = all.filter((task) => assignedTo(task.config, user.email));
  const showMine = show !== "all" && mine.length > 0;
  const tasks = showMine ? mine : all;
  const decided = await recentDecisions(scope);

  return (
    <>
      <PageHeader title="Tasks" description="Approvals waiting on a person. Deciding here works the same as the emailed link." />
      <PageBody className="grid content-start gap-4">
        <div className="grid max-w-3xl gap-4">
          <Notices error={error} notice={notice} />
          {all.length > 0 ? (
            <nav className="segmented w-fit" aria-label="Which tasks">
              <Link href="/tasks" data-active={showMine}>
                Assigned to me ({mine.length})
              </Link>
              <Link href="/tasks?show=all" data-active={!showMine}>
                Everything ({all.length})
              </Link>
            </nav>
          ) : null}
          {tasks.length === 0 ? (
            <EmptyState title="Nothing waiting on you">Approval steps show up here while their run waits. You can also decide from the link they email.</EmptyState>
          ) : (
            <ul className="grid gap-3">
              {tasks.map((task) => {
                const body = (task.triggerPayload as { body?: unknown } | null)?.body;
                const preview = body === undefined ? "" : JSON.stringify(body, null, 2);
                return (
                  <li key={task.id} className="panel">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{task.workflowName}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Waiting at <span className="font-mono">{task.stepKey}</span>, <TimeAgo date={task.createdAt} />
                          {task.startedBy ? `, started by ${task.startedBy}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {task.tenantName ? <Pill>{task.tenantName}</Pill> : null}
                        {assignedTo(task.config, user.email) ? <Pill tone="ember">assigned to you</Pill> : null}
                      </div>
                    </div>
                    {Array.isArray(task.payload) && task.payload.length > 0 ? (
                      <div className="border-b border-line px-4 py-3">
                        <p className="label mb-2">The agent wants to make {task.payload.length === 1 ? "this change" : `these ${task.payload.length} changes`}</p>
                        <ol className="grid gap-2">
                          {(task.payload as ProposedCall[]).map((call, index) => (
                            <li key={index} className="rounded-md border border-line bg-sunken/50 p-2 text-[13px]">
                              <p className="font-medium">{call.label}</p>
                              <p className="font-mono text-[11px] text-muted">
                                {call.method} {call.path}
                              </p>
                              {call.reason ? <p className="mt-1 text-xs">{call.reason}</p> : null}
                              <pre className="code mt-1.5 max-h-40 !p-2 !text-[11px]">{JSON.stringify(call.input, null, 2)}</pre>
                            </li>
                          ))}
                        </ol>
                        <p className="hint mt-2">Approving runs exactly these calls, in this order. Rejecting runs none of them.</p>
                      </div>
                    ) : null}
                    {preview && preview !== "{}" ? (
                      <details className="border-b border-line px-4 py-2">
                        <summary className="cursor-pointer text-xs text-muted">What started it</summary>
                        <pre className="code mt-2 max-h-56 !text-[11px]">{preview.slice(0, 4000)}</pre>
                      </details>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                      {mayDecideTask(user, task.config) ? (
                      <form action={decideTask.bind(null, task.id)} className="flex flex-1 gap-2 sm:flex-none">
                        <button type="submit" name="decision" value="approved" className="btn btn-primary flex-1 sm:flex-none">
                          Approve
                        </button>
                        <button type="submit" name="decision" value="rejected" className="btn flex-1 sm:flex-none">
                          Reject
                        </button>
                      </form>
                      ) : (
                        <span className="text-xs text-muted">Waiting on the people this approval names.</span>
                      )}
                      <Link href={`/workflows/${task.workflowId}/runs/${task.runId}`} className="btn btn-ghost btn-sm ml-auto">
                        Open run
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {decided.length > 0 ? (
            <section className="panel overflow-hidden">
              <div className="panel-head">
                <h2 className="panel-title">Recently decided</h2>
              </div>
              <ul className="divide-y divide-line text-[13px]">
                {decided.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                    <Pill tone={row.status === "approved" ? "ok" : "bad"}>{row.status}</Pill>
                    <Link href={`/workflows/${row.workflowId}/runs/${row.runId}`} className="min-w-0 flex-1 truncate hover:text-ember">
                      {row.workflowName} <span className="font-mono text-xs text-muted">{row.stepKey}</span>
                    </Link>
                    <span className="text-xs text-muted">
                      {row.decidedBy && row.decidedBy !== "link" ? row.decidedBy : "by link"}
                      {row.decidedAt ? (
                        <>
                          , <TimeAgo date={row.decidedAt} />
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </PageBody>
    </>
  );
}
