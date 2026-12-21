import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { RunWatcher } from "@/components/run-watcher";
import { Icon, PageBody, PageHeader, StatusBadge, formatDuration } from "@/components/ui";
import { cancelRun, dismissDeadLetter, retryFromStep, retryRun } from "@/lib/actions/workflows";
import { saveRunAsTest } from "@/lib/actions/tests";
import { hasRole } from "@/lib/auth/roles";
import { getScope, scopeAllows } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { getRun } from "@/lib/workflows/queries";

export default async function RunPage({ params }: { params: Promise<{ id: string; runId: string }> }) {
  const user = await currentUser();
  const { id, runId } = await params;
  const found = await getRun(runId);
  if (!found || found.run.workflowId !== id || !scopeAllows(await getScope(user), found.run.tenantId)) notFound();
  const { run, steps } = found;
  const total = run.startedAt && run.finishedAt ? run.finishedAt.getTime() - run.startedAt.getTime() : null;
  const stepTotal = Math.max(1, steps.reduce((sum, step) => sum + (step.durationMs ?? 0), 0));
  const finished = run.status === "succeeded" || run.status === "failed" || run.status === "cancelled";
  const active = run.status === "queued" || run.status === "running" || run.status === "waiting";
  const stopping = run.status === "running" && run.cancelRequestedAt != null;
  const starts = steps.map((_, index) => steps.slice(0, index).reduce((sum, step) => sum + (step.durationMs ?? 0), 0));

  return (
    <>
      <RunWatcher status={run.status} />
      <PageHeader
        back={{ href: `/workflows/${id}/runs`, label: "Runs" }}
        title={
          <span className="flex items-center gap-3">
            Run <span className="font-mono text-sm font-normal text-muted">{run.id.slice(0, 8)}</span>
            <StatusBadge status={run.status} className="!text-[13px]" />
          </span>
        }
        actions={
          <>
            <Link href={`/workflows/${id}`} className="btn">
              Open workflow
            </Link>
            {active && hasRole(user.role, "operator") ? (
              stopping ? (
                <button type="button" className="btn" disabled>
                  Stopping after this step…
                </button>
              ) : (
                <form action={cancelRun.bind(null, id, run.id)}>
                  <ConfirmButton message="Cancel this run? Steps that already ran are not undone." className="btn btn-danger">
                    Cancel run
                  </ConfirmButton>
                </form>
              )
            ) : null}
            {(run.status === "succeeded" || run.status === "failed") && hasRole(user.role, "editor") ? (
              <form action={saveRunAsTest.bind(null, id, run.id)}>
                <button type="submit" className="btn" title="Keep this run's input and step outputs, to replay after you change the workflow">
                  Save as test
                </button>
              </form>
            ) : null}
            {finished && hasRole(user.role, "operator") && steps.some((step) => step.status === "failed") ? (
              <form action={retryFromStep.bind(null, id, run.id, steps.find((step) => step.status === "failed")?.stepKey ?? "")}>
                <button type="submit" className="btn">
                  Retry from failed step
                </button>
              </form>
            ) : null}
            {finished && hasRole(user.role, "operator") ? (
              <form action={retryRun.bind(null, id, run.id)}>
                <button type="submit" className="btn btn-primary">
                  <Icon name="play" className="h-3 w-3" />
                  Run again
                </button>
              </form>
            ) : null}
          </>
        }
      />
      <PageBody className="grid content-start gap-4">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4 [&>div]:bg-surface [&>div]:px-4 [&>div]:py-3">
          <div>
            <dt className="eyebrow">Queued</dt>
            <dd className="mt-1 text-[13px]">{run.createdAt.toLocaleString()}</dd>
          </div>
          <div>
            <dt className="eyebrow">Duration</dt>
            <dd className="mt-1 font-mono text-[13px]">{total !== null ? formatDuration(total) : "—"}</dd>
          </div>
          <div>
            <dt className="eyebrow">Steps</dt>
            <dd className="mt-1 font-mono text-[13px]">{steps.length}</dd>
          </div>
          <div>
            <dt className="eyebrow">Failed</dt>
            <dd className={`mt-1 font-mono text-[13px] ${steps.some((step) => step.status === "failed") ? "text-bad" : ""}`}>
              {steps.filter((step) => step.status === "failed").length}
            </dd>
          </div>
        </dl>

        {run.deadLetterAt ? (
          <div className="notice notice-bad flex flex-wrap items-center justify-between gap-2">
            <span>
              In the dead-letter queue: this run still failed after {run.attempt} {run.attempt === 1 ? "attempt" : "attempts"}. Fix the cause, then run it again or dismiss it.
            </span>
            {hasRole(user.role, "operator") ? (
              <form action={dismissDeadLetter.bind(null, id, run.id)}>
                <button type="submit" className="btn btn-sm">
                  Dismiss
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
        {run.attempt > 1 && !run.deadLetterAt ? <p className="hint">Attempt {run.attempt}, started automatically after an earlier attempt failed.</p> : null}
        {run.error ? <p className="notice notice-bad font-mono text-xs">{run.error}</p> : null}
        {steps.length === 0 && run.status !== "failed" ? (
          <p className="notice border-line bg-surface text-muted">
            {finished ? "No steps ran. Every link from the trigger had a condition that did not match." : "Waiting for the worker to pick this run up."}
          </p>
        ) : null}

        {steps.length > 0 ? (
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Timeline</h2>
              <span className="font-mono text-xs text-muted">{formatDuration(stepTotal)} in steps</span>
            </div>
            <ol className="grid gap-1 p-4">
              {steps.map((step, index) => {
                const width = Math.max(1.5, ((step.durationMs ?? 0) / stepTotal) * 100);
                const left = Math.min(98.5, (starts[index] / stepTotal) * 100);
                return (
                  <li key={step.id} className="grid grid-cols-[9rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-xs">
                    <a href={`#step-${step.id}`} className="truncate font-mono hover:text-ember">
                      {step.stepKey}
                    </a>
                    <span className="relative h-4 rounded bg-sunken">
                      <span
                        className={`absolute top-0.5 bottom-0.5 rounded-sm ${step.status === "failed" ? "bg-bad" : step.status === "succeeded" ? "bg-ok" : "bg-muted"}`}
                        style={{ left: `${left}%`, width: `${width}%` }}
                      />
                    </span>
                    <span className="text-right font-mono text-muted">{step.durationMs != null ? formatDuration(step.durationMs) : ""}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}

        <details className="panel group">
          <summary className="flex h-10 cursor-pointer list-none items-center justify-between px-4">
            <span className="panel-title">Trigger input</span>
            <span className="text-xs text-muted group-open:hidden">Show</span>
            <span className="hidden text-xs text-muted group-open:inline">Hide</span>
          </summary>
          <pre className="code m-4 mt-0 max-h-80">{JSON.stringify(run.triggerPayload, null, 2)}</pre>
        </details>

        <ol className="grid gap-3">
          {steps.map((step, index) => (
            <li key={step.id} id={`step-${step.id}`} className="panel scroll-mt-4 overflow-hidden">
              <div className="panel-head">
                <p className="flex min-w-0 items-center gap-2.5">
                  <span className="font-mono text-[11px] text-muted">{String(index + 1).padStart(2, "0")}</span>
                  <span className="truncate font-mono text-[13px] font-medium">{step.stepKey}</span>
                </p>
                <p className="flex items-center gap-3 font-mono text-xs text-muted">
                  {step.responseStatus ? (
                    <span className={step.responseStatus >= 400 ? "text-bad" : "text-ok"}>HTTP {step.responseStatus}</span>
                  ) : null}
                  {step.durationMs != null ? <span>{formatDuration(step.durationMs)}</span> : null}
                  <StatusBadge status={step.status} />
                </p>
              </div>
              <div className="grid gap-3 p-4 lg:grid-cols-2">
                <div className="grid min-w-0 content-start gap-1.5">
                  <p className="eyebrow">Request</p>
                  <pre className="code max-h-96">{JSON.stringify(step.requestRedacted, null, 2)}</pre>
                </div>
                <div className="grid min-w-0 content-start gap-1.5">
                  <p className="eyebrow">{step.error && !step.responseBody ? "Error" : "Response"}</p>
                  <pre className={`code max-h-96 ${step.error && !step.responseBody ? "text-bad" : ""}`}>{formatBody(step.responseBody || (step.responseStatus && !step.responseBody ? `HTTP ${step.responseStatus} with an empty body. ${step.error ?? ""}`.trim() : step.error || ""))}</pre>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </PageBody>
    </>
  );
}

function formatBody(body: string) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
