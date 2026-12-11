import Link from "next/link";
import type { WorkerHealth } from "@/lib/runs/health";

const looks: Record<WorkerHealth["state"], { dot: string; text: string }> = {
  ok: { dot: "bg-ok", text: "Workers online" },
  idle: { dot: "bg-muted", text: "No worker online" },
  down: { dot: "bg-bad pulse-dot", text: "No worker online" },
  backlog: { dot: "bg-warn pulse-dot", text: "Runs are waiting" },
};

// A small always-visible worker indicator for the sidebar.
export function WorkerStatus({ health, href, compact = false }: { health: Pick<WorkerHealth, "state" | "online" | "queued" | "running">; href?: string; compact?: boolean }) {
  const look = looks[health.state];
  const detail = `${health.online} worker${health.online === 1 ? "" : "s"} online · ${health.running} running · ${health.queued} queued`;
  const body = (
    <>
      <span className={`h-2 w-2 shrink-0 rounded-full ${look.dot}`} />
      {compact ? (
        <span className="sr-only">{`${look.text}. ${detail}`}</span>
      ) : (
        <span className="min-w-0">
          <span className="block truncate text-[11.5px] text-nav-ink">{look.text}</span>
          <span className="block truncate text-[10.5px] text-nav-muted">
            {health.online} online · {health.queued} queued
          </span>
        </span>
      )}
    </>
  );
  const className = `flex items-center gap-2 rounded-md ${compact ? "h-9 w-9 justify-center" : "px-2 py-1.5"} hover:bg-white/5`;
  return href ? (
    <Link href={href} title={detail} className={className}>
      {body}
    </Link>
  ) : (
    <div title={detail} className={className}>
      {body}
    </div>
  );
}
