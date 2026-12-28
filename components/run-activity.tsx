// Fourteen days of runs as tiny stacked bars: failures on top in red, successes below.
export function RunActivity({ days, className = "" }: { days: { day: string; succeeded: number; failed: number }[]; className?: string }) {
  const peak = Math.max(1, ...days.map((day) => day.succeeded + day.failed));
  const total = days.reduce((sum, day) => sum + day.succeeded + day.failed, 0);
  const failed = days.reduce((sum, day) => sum + day.failed, 0);
  const label = total === 0 ? `No runs in ${days.length} days` : `${total} run${total === 1 ? "" : "s"} in ${days.length} days${failed ? `, ${failed} failed` : ""}`;
  return (
    <span role="img" aria-label={label} title={label} className={`flex h-5 items-end gap-px ${className}`}>
      {days.map((day) => {
        const okHeight = (day.succeeded / peak) * 100;
        const badHeight = (day.failed / peak) * 100;
        return (
          <span key={day.day} className="flex h-full w-1 flex-col justify-end" title={`${day.day}: ${day.succeeded} ok, ${day.failed} failed`}>
            {day.failed > 0 ? <span className="w-full rounded-t-[1px] bg-bad" style={{ height: `${Math.max(badHeight, 12)}%` }} /> : null}
            {day.succeeded > 0 ? <span className={`w-full bg-ok/70 ${day.failed > 0 ? "" : "rounded-t-[1px]"}`} style={{ height: `${Math.max(okHeight, 12)}%` }} /> : null}
            {day.succeeded + day.failed === 0 ? <span className="h-px w-full bg-line-strong" /> : null}
          </span>
        );
      })}
    </span>
  );
}
