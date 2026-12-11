// Steps succeeded + skipped = total for one run. Failed steps count toward neither, so the sum shows the gap.
export function StepTally({ succeeded, failed, total, status }: { succeeded: number; failed: number; total: number; status?: string }) {
  if (total === 0 || status === "queued") return <span className="font-mono text-[11px] text-muted">—</span>;
  const skipped = Math.max(0, total - succeeded - failed);
  return (
    <span className="font-mono text-[11px] text-muted" title={`${succeeded} succeeded, ${skipped} skipped${failed ? `, ${failed} failed` : ""}, ${total} steps`}>
      <span className={failed > 0 ? "text-bad" : "text-ok"}>{succeeded}</span> + {skipped} = {total}
    </span>
  );
}
