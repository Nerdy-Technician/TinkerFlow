import type { DebugRun } from "@/lib/actions/debug";
import { runSummary, runsPerDay } from "@/lib/workflows/editor-state";

const strip: Record<string, string> = { succeeded: "bg-ok", failed: "bg-bad", waiting: "bg-warn", running: "bg-ember", queued: "bg-muted" };

export function DebugPanel({
  runs,
  stepKeys,
  selectedId,
  loading,
  now,
  onSelect,
}: {
  runs: DebugRun[];
  stepKeys: string[];
  selectedId: string | null;
  loading: boolean;
  now: Date;
  onSelect: (id: string) => void;
}) {
  const days = runsPerDay(runs.map((run) => new Date(run.createdAt)), now);
  const peak = Math.max(1, ...days.map((day) => day.count));
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-4 py-3">
        <p className="eyebrow">Debug</p>
        <h2 className="text-sm font-semibold">Recent runs</h2>
        <p className="hint mt-1">Pick a run to see it on the canvas. Click a step for what it sent and got back.</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {loading ? <p className="p-2 text-xs text-muted">Loading runs…</p> : null}
        {!loading && runs.length === 0 ? <p className="p-2 text-xs text-muted">No runs yet. Execute the workflow to see one here.</p> : null}
        {runs.map((run) => {
          const summary = runSummary(stepKeys, run.steps);
          return (
            <button
              key={run.id}
              type="button"
              onClick={() => onSelect(run.id)}
              className={`mb-1 flex w-full items-center gap-2.5 overflow-hidden rounded-md border text-left ${selectedId === run.id ? "border-ember bg-ember/5" : "border-line hover:border-line-strong"}`}
            >
              <span className={`w-1 self-stretch ${strip[run.status] ?? "bg-muted"}`} />
              <span className="min-w-0 flex-1 py-1.5">
                <span className="block text-xs">{new Date(run.createdAt).toLocaleString()}</span>
                <span className="block truncate text-[11px] text-muted">{run.error ?? run.source ?? run.status}</span>
              </span>
              <span className="pr-2.5 font-mono text-[11px] text-muted" title="Succeeded + skipped = total steps">
                <span className={summary.failed > 0 ? "text-bad" : "text-ok"}>{summary.succeeded}</span> + {summary.skipped} = {summary.total}
              </span>
            </button>
          );
        })}
      </div>
      <div className="border-t border-line p-3">
        <p className="eyebrow mb-1.5">Runs per day, last 14 days</p>
        <div className="flex h-12 items-end gap-0.5" role="img" aria-label={`Runs per day: ${days.map((day) => day.count).join(", ")}`}>
          {days.map((day) => (
            <span key={day.day} title={`${day.day}: ${day.count}`} className="flex-1 rounded-t-sm bg-muted/40" style={{ height: `${Math.max(4, (day.count / peak) * 100)}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
