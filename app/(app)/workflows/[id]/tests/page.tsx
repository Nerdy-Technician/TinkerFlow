import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState, Notices, PageBody, PageHeader, Pill, TimeAgo } from "@/components/ui";
import { deleteTest, renameTest, runWorkflowTests } from "@/lib/actions/tests";
import { hasRole } from "@/lib/auth/roles";
import { getScope, tenantFilter, workflowVisible } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { workflowTests, workflows } from "@/lib/db/schema";
import type { ReplayResult } from "@/lib/tests/replay";

const changeLabels = { changed: "output changed", missing: "no longer runs", new: "new step", unrecorded: "calls out, nothing recorded" };

export default async function TestsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const { notice, error } = await searchParams;
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.id, id));
  const scope = await getScope(user);
  if (!workflow || !workflowVisible(scope, workflow)) notFound();
  // A test holds one run's data, so tenant-limited staff only see tests saved from their tenants' runs.
  const tests = await db
    .select()
    .from(workflowTests)
    .where(and(eq(workflowTests.workflowId, id), tenantFilter(scope, workflowTests.tenantId)))
    .orderBy(desc(workflowTests.createdAt));
  const canRun = hasRole(user.role, "operator");
  const canEdit = hasRole(user.role, "editor");

  return (
    <>
      <PageHeader
        back={{ href: `/workflows/${id}/runs`, label: "Runs" }}
        title={`Tests for ${workflow.name}`}
        description="Saved runs replayed against the draft. Steps that call apps or the web replay their recorded result; the workflow's own logic runs again."
        actions={
          canRun && tests.length > 0 ? (
            <form action={runWorkflowTests.bind(null, id, undefined)}>
              <button type="submit" className="btn btn-primary">
                Run all tests
              </button>
            </form>
          ) : null
        }
      />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        {tests.length === 0 ? (
          <EmptyState title="No tests yet" action={<Link href={`/workflows/${id}/runs`} className="btn">Pick a run</Link>}>
            Open a finished run and choose Save as test. Then change the workflow and run the test to check nothing broke.
          </EmptyState>
        ) : (
          <ul className="grid max-w-4xl gap-3">
            {tests.map((test) => {
              const result = test.lastResult as ReplayResult | null;
              const failing = result?.differences.filter((difference) => difference.change !== "new") ?? [];
              return (
                <li key={test.id} className="panel">
                  <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                    {test.lastPassed === null ? <Pill>not run</Pill> : test.lastPassed ? <Pill tone="ok">passed</Pill> : <Pill tone="bad">failed</Pill>}
                    {canEdit ? (
                      <form action={renameTest.bind(null, id, test.id)} className="min-w-0 flex-1">
                        <input name="name" defaultValue={test.name} aria-label="Test name" className="field !h-7 border-transparent bg-transparent font-medium hover:border-line-strong" />
                      </form>
                    ) : (
                      <span className="min-w-0 flex-1 truncate font-medium">{test.name}</span>
                    )}
                    <span className="text-xs text-muted">
                      expects {test.expectedStatus}
                      {test.lastRunAt ? (
                        <>
                          , ran <TimeAgo date={test.lastRunAt} />
                        </>
                      ) : null}
                    </span>
                  </div>
                  {result && !result.passed ? (
                    <div className="grid gap-2 px-4 py-3 text-[13px]">
                      {result.status !== result.expectedStatus ? (
                        <p className="notice notice-bad">
                          The run {result.status} instead of {result.expectedStatus}
                          {result.error ? `: ${result.error}` : "."}
                        </p>
                      ) : null}
                      {failing.map((difference) => (
                        <details key={difference.stepKey} className="rounded-md border border-line">
                          <summary className="flex cursor-pointer items-center gap-2 px-3 py-1.5">
                            <span className="font-mono text-xs">{difference.stepKey}</span>
                            <span className="text-xs text-bad">{changeLabels[difference.change]}</span>
                          </summary>
                          {difference.change === "changed" ? (
                            <div className="grid gap-2 border-t border-line p-3 md:grid-cols-2">
                              <div>
                                <p className="label mb-1">Recorded</p>
                                <pre className="code max-h-48 !text-[11px]">{JSON.stringify(difference.expected, null, 2)}</pre>
                              </div>
                              <div>
                                <p className="label mb-1">Now</p>
                                <pre className="code max-h-48 !text-[11px]">{JSON.stringify(difference.actual, null, 2)}</pre>
                              </div>
                            </div>
                          ) : difference.change === "unrecorded" ? (
                            <p className="border-t border-line px-3 py-2 text-xs text-muted">This step was added after the run was saved and calls out, so the test can&apos;t replay it. Save a new run as a test.</p>
                          ) : null}
                        </details>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2 border-t border-line bg-sunken/40 px-4 py-2">
                    {result?.differences.some((difference) => difference.change === "new") ? <span className="text-xs text-muted">New steps since the run was saved don&apos;t fail the test.</span> : null}
                    <div className="ml-auto flex gap-2">
                      {canEdit ? (
                        <form action={deleteTest.bind(null, id, test.id)}>
                          <ConfirmButton message="Delete this test?" className="btn btn-ghost btn-sm">
                            Delete
                          </ConfirmButton>
                        </form>
                      ) : null}
                      {canRun ? (
                        <form action={runWorkflowTests.bind(null, id, test.id)}>
                          <button type="submit" className="btn btn-sm">
                            Run
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PageBody>
    </>
  );
}
