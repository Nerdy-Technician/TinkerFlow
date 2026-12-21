import Link from "next/link";

const iconPaths = {
  chart: "M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V6.5",
  flow: "M3 3.5h4v3H3zM9 9.5h4v3H9zM5 6.5v2.5a1 1 0 0 0 1 1h3",
  apps: "M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z",
  plus: "M8 3v10M3 8h10",
  plug: "M5.5 2v3M10.5 2v3M3.5 5h9v2.5a4.5 4.5 0 0 1-9 0zM8 12v2.5",
  folder: "M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z",
  pencil: "M10.5 2.5l3 3L6 13H3v-3zM9 4l3 3",
  undo: "M5 4 2.5 6.5 5 9M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7",
  redo: "M11 4l2.5 2.5L11 9M13.5 6.5H6a3.5 3.5 0 0 0 0 7h3",
  fit: "M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10",
  download: "M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10",
  save: "M3 2.5h8l2.5 2.5v8.5H3zM5.5 2.5v3h4v-3M5 13.5V9.5h6v4",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  bug: "M5.5 5.5a2.5 2.5 0 0 1 5 0v4a2.5 2.5 0 0 1-5 0zM5.5 8H2.5M13.5 8h-3M3.5 4.5l2 1.5M12.5 4.5l-2 1.5M3.5 12.5l2-1.5M12.5 12.5l-2-1.5",
  wrench: "M10 2.5a3 3 0 0 0-2.9 3.8L2.5 11l2.5 2.5 4.7-4.6A3 3 0 0 0 13.5 6l-2 2-2-.5-.5-2 2-2z",
  close: "M4 4l8 8M12 4l-8 8",
  runner: "M9.5 3a1 1 0 1 0 0-.01M6 14l2-4 2 2v3M8 10l1-4-3 1-1 2M9 6l2 2h2",
  search: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5",
  back: "M10 3 5 8l5 5",
  play: "M5 3.5v9l7-4.5z",
  bolt: "M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z",
  clock: "M8 14.5A6.5 6.5 0 1 0 8 1.5a6.5 6.5 0 0 0 0 13zM8 4.5V8l2.5 1.5",
  hook: "M6 3.5a2.5 2.5 0 1 1 3 2.45V9a2.5 2.5 0 1 0 2.5 2.5M4.5 9.5a2.5 2.5 0 1 0 2.5 2.5",
  hand: "M5.5 8V3.5a1 1 0 0 1 2 0V7m0-1.5a1 1 0 0 1 2 0V7m0-.5a1 1 0 0 1 2 0V10a4 4 0 0 1-4 4h-.5a4 4 0 0 1-3.3-1.8L2.5 10a1 1 0 0 1 1.6-1.2l1.4 1.2",
  out: "M6 2.5H3.5v11H6M10 5l3 3-3 3M13 8H6",
  upload: "M8 10.5V2.5M4.5 6 8 2.5 11.5 6M2.5 10.5v3h11v-3",
  trash: "M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 9h6l.5-9",
  copy: "M5.5 5.5h7v8h-7zM3.5 10.5v-8h7",
  history: "M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.5H5M8 5v3l2 1.5",
  gear: "M8 10.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5zM8 1.5v1.75M8 12.75v1.75M1.5 8h1.75M12.75 8h1.75M3.4 3.4l1.25 1.25M11.35 11.35l1.25 1.25M3.4 12.6l1.25-1.25M11.35 4.65l1.25-1.25",
  globe: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM2.5 8h11M8 2.6c1.5 1.5 2.3 3.4 2.3 5.4s-.8 3.9-2.3 5.4c-1.5-1.5-2.3-3.4-2.3-5.4s.8-3.9 2.3-5.4z",
  braces: "M6.2 3.2 3.6 6.1 6.2 9M6.2 12.8 3.6 9.9M9.8 3.2 12.4 6.1 9.8 9M9.8 12.8 12.4 9.9",
  sliders: "M2.5 4.5h11M2.5 8h11M2.5 11.5h11M6 3.2v2.6M10.5 6.7v2.6M7 10.2v2.6",
  funnel: "M2.5 3.2h11L9.2 8.2v3.6L6.8 13.2V8.2z",
  reshape: "M2.8 5h6.2M7.2 3.2 9.2 5 7.2 6.8M13.2 11H7M9 9.2 7 11l2 1.8",
  fork: "M3 4h4.2a2.2 2.2 0 0 1 0 4.4H3M9.2 4H13M9.2 12H13M11.2 2.6v2.6M11.2 10.6v2.6",
  repeat: "M11.6 6.2A4.1 4.1 0 1 0 12 9.4M12.2 3.4v3H9.2",
  branch: "M3.2 4.2h3v3h-3zM10 10h3v3h-3zM10 3.2h3v3h-3zM6.2 5.6h2a2 2 0 0 1 2 2v1.2",
  halt: "M5.2 3h5.6L13.2 5.4v5.2L10.8 13H5.2L2.8 10.6V5.4z",
  mail: "M2.6 4.2h10.8v7.6H2.6zM2.8 4.6l5.2 3.8 5.2-3.8",
  terminal: "M3 3.4h10v9.2H3zM5 6.4l2 1.6-2 1.6M8.4 10.4H11",
  database: "M4 4.4c0-1 1.8-1.9 4-1.9s4 .9 4 1.9v7.2c0 1-1.8 1.9-4 1.9s-4-.9-4-1.9zM4 4.4c0 1 1.8 1.9 4 1.9s4-.9 4-1.9M4 8c0 1 1.8 1.9 4 1.9s4-.9 4-1.9",
  spark: "M8 2.2 9.1 6.4 13.2 8 9.1 9.6 8 13.8 6.9 9.6 2.8 8l4.1-1.6z",
  reply: "M6.2 4.2 2.6 8l3.6 3.8M3.2 8h6.2a3 3 0 0 1 3 3v1.2",
  stamp: "M8 2.4a5.6 5.6 0 1 0 0 11.2A5.6 5.6 0 0 0 8 2.4zM5.4 8.2l1.8 1.8 3.4-3.6",
  key: "M5.5 10.5a3 3 0 1 1 2.6-1.5L13.5 14.4M11 11.9l1.4-1.4M9.6 13.3l1-1",
  puzzle: "M3.2 5.4V3.2h2.4c0 .9.7 1.5 1.6 1.5s1.6-.6 1.6-1.5h2.4v2.4c-.9 0-1.5.7-1.5 1.6s.6 1.6 1.5 1.6v2.4H8.8c0-.9-.7-1.5-1.6-1.5s-1.6.6-1.6 1.5H3.2V8.6c.9 0 1.5-.7 1.5-1.6s-.6-1.6-1.5-1.6z",
} as const;

export type IconName = keyof typeof iconPaths;

export function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={iconPaths[name]} />
    </svg>
  );
}

export function PageHeader({
  title,
  back,
  description,
  actions,
  lead,
}: {
  title: React.ReactNode;
  back?: { href: string; label: string };
  description?: React.ReactNode;
  actions?: React.ReactNode;
  lead?: React.ReactNode;
}) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {lead}
        <div className="min-w-0">
          {back ? (
            <Link href={back.href} className="flex w-fit items-center gap-1 text-xs text-muted hover:text-ink">
              <Icon name="back" className="h-3 w-3" />
              {back.label}
            </Link>
          ) : null}
          <h1 className="truncate text-[17px] leading-tight font-semibold">{title}</h1>
          {description ? <p className="mt-0.5 truncate text-xs text-muted">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function PageBody({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`min-h-0 flex-1 overflow-auto p-6 ${className}`}>{children}</div>;
}

const statusStyles: Record<string, { dot: string; text: string }> = {
  succeeded: { dot: "bg-ok", text: "text-ok" },
  failed: { dot: "bg-bad", text: "text-bad" },
  running: { dot: "bg-warn pulse-dot", text: "text-warn" },
  queued: { dot: "bg-muted", text: "text-muted" },
  skipped: { dot: "bg-line-strong", text: "text-muted" },
  waiting: { dot: "bg-warn", text: "text-warn" },
  cancelled: { dot: "bg-line-strong", text: "text-muted" },
};

export function StatusBadge({ status, className = "" }: { status: string; className?: string }) {
  const style = statusStyles[status] ?? statusStyles.queued;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-xs ${style.text} ${className}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}

const methodStyles: Record<string, string> = {
  GET: "text-ok bg-ok/10",
  POST: "text-ember bg-ember/10",
  PUT: "text-warn bg-warn/10",
  PATCH: "text-warn bg-warn/10",
  DELETE: "text-bad bg-bad/10",
};

export function MethodBadge({ method, className = "" }: { method: string; className?: string }) {
  const upper = method.toUpperCase();
  return (
    <span className={`inline-flex h-[18px] min-w-10 shrink-0 items-center justify-center rounded px-1 font-mono text-[10px] font-medium ${methodStyles[upper] ?? "bg-sunken text-muted"} ${className}`}>
      {upper}
    </span>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="canvas-dots grid place-items-center rounded-lg border border-dashed border-line-strong px-6 py-14 text-center">
      <div className="max-w-sm">
        <p className="text-sm font-semibold">{title}</p>
        {children ? <p className="mt-1 text-[13px] text-muted">{children}</p> : null}
        {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
      </div>
    </div>
  );
}

export function Notices({ error, notice }: { error?: string; notice?: string }) {
  return (
    <>
      {error ? <p className="notice notice-bad">{error}</p> : null}
      {notice ? <p className="notice notice-ok">{notice}</p> : null}
    </>
  );
}

export function Section({
  title,
  description,
  actions,
  footer,
  children,
  flush = false,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  flush?: boolean;
}) {
  return (
    <section className="panel">
      <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="panel-title">{title}</h2>
          {description ? <p className="hint mt-0.5">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children ? <div className={flush ? "" : "grid gap-4 p-4"}>{children}</div> : null}
      {footer ? <div className="flex items-center justify-end gap-2 border-t border-line bg-sunken/40 px-4 py-2.5">{footer}</div> : null}
    </section>
  );
}

export function Pill({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "ok" | "bad" | "warn" | "ember" }) {
  const tones = {
    muted: "border-line bg-sunken text-muted",
    ok: "border-ok/30 bg-ok/10 text-ok",
    bad: "border-bad/30 bg-bad/10 text-bad",
    warn: "border-warn/30 bg-warn/10 text-warn",
    ember: "border-ember/30 bg-ember/10 text-ember",
  };
  return <span className={`inline-flex h-5 w-fit items-center rounded border px-1.5 font-mono text-[10.5px] whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

export function formatDuration(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function timeAgo(date: Date, now = Date.now()) {
  const seconds = Math.round((now - date.getTime()) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

export function exactTime(date: Date) {
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
}

// A relative time ("3h ago") that shows the exact date and time on hover.
export function TimeAgo({ date, bare = false, className = "" }: { date: Date; bare?: boolean; className?: string }) {
  const text = timeAgo(date);
  return (
    <time dateTime={date.toISOString()} title={exactTime(date)} className={`cursor-help underline decoration-line-strong decoration-dotted underline-offset-2 ${className}`}>
      {bare ? text.replace(/ ago$/, "") : text}
    </time>
  );
}
