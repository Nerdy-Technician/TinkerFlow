import type { CSSProperties, ReactNode } from "react";

// The branded two-column frame shared by the sign-in page and the first-run wizard.
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-bg text-ink lg:grid-cols-[minmax(0,1fr)_32rem]">
      <section className="relative hidden overflow-hidden bg-nav text-nav-ink lg:flex lg:flex-col lg:justify-between lg:p-10">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage: "radial-gradient(var(--nav-line) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-white.svg" alt="TinkerFlow" className="relative h-9 w-fit" />
        <SampleRun />
        <p className="relative max-w-sm text-sm leading-relaxed text-nav-muted">
          Build workflows from the APIs your team already uses, and run them on your own hardware.
        </p>
      </section>
      <section className="flex items-center justify-center px-6 py-16 lg:px-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/wordmark.svg" alt="TinkerFlow" className="h-8 w-auto dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/wordmark-white.svg" alt="" className="hidden h-8 w-auto dark:block" />
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}

// A sample workflow that plays one run on load: the trigger fires, the ticket step succeeds,
// the success branch lights up and the failure branch is skipped. It then holds still.
function SampleRun() {
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden>
      <FlowNode label="Webhook trigger" title="webhook" detail="POST /api/webhooks/…" status="Received" at={0.3} tone="ember" />
      <Wire at={0.6} />
      <FlowNode label="Create ticket" title="createTicket" detail="Ticketing /tickets" status="Succeeded in 214 ms" at={1.1} tone="ok" />
      <Wire at={1.4} />
      <div className="mx-auto grid w-[70%] grid-cols-2">
        <span className="auth-branch relative h-6 border-t border-l border-nav-line" style={delay(1.7)} />
        <span className="h-6 border-t border-r border-nav-line" />
      </div>
      <div className="grid grid-cols-2 gap-6">
        <FlowNode label="On success" title="notifyTeam" detail="Chat /messages" status="Posted to #helpdesk" at={2} tone="ok" />
        <FlowNode label="On failure" title="pageOnCall" detail="Alerts /incidents" status="Skipped" at={2} tone="skip" />
      </div>
    </div>
  );
}

const delay = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });

function FlowNode({
  label,
  title,
  detail,
  status,
  at,
  tone,
}: {
  label: string;
  title: string;
  detail: string;
  status: string;
  at: number;
  tone: "ember" | "ok" | "skip";
}) {
  const statusColor = tone === "ember" ? "text-[var(--ember)]" : tone === "ok" ? "text-[var(--ok)]" : "text-nav-muted";
  return (
    <div
      className={`rounded-lg border border-nav-line bg-white/[0.03] backdrop-blur-sm ${tone === "skip" ? "auth-skip" : `auth-node auth-node-${tone}`}`}
      style={delay(at)}
    >
      <p className="border-b border-nav-line px-3 py-1.5 text-[11px] text-nav-muted">{label}</p>
      <div className="px-3 py-2">
        <p className="font-mono text-[13px] text-nav-ink">{title}</p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-nav-muted">{detail}</p>
        <p className={`auth-status mt-1.5 truncate text-[11px] ${statusColor}`} style={delay(at)}>
          {status}
        </p>
      </div>
    </div>
  );
}

function Wire({ at }: { at: number }) {
  return (
    <div className="relative mx-auto h-6 w-px bg-nav-line">
      <span className="auth-wire absolute inset-0 origin-top bg-[var(--ok)]" style={delay(at)} />
    </div>
  );
}
