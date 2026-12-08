import type { ReactNode } from "react";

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
        <div className="relative mx-auto w-full max-w-md font-mono text-xs">
          <FlowNode kicker="TRIGGER" title="webhook" detail="POST /api/webhooks/…" accent />
          <Wire />
          <FlowNode kicker="POST" title="createTicket" detail="Ticketing /tickets" />
          <Wire />
          <div className="mx-auto grid w-[70%] grid-cols-2">
            <span className="h-6 border-t border-l border-[var(--ok)]" />
            <span className="h-6 border-t border-r border-[var(--bad)]" />
          </div>
          <div className="grid grid-cols-2 gap-6">
            <FlowNode kicker="success" title="notifyTeam" detail="Chat /messages" tone="text-[var(--ok)]" />
            <FlowNode kicker="failure" title="pageOnCall" detail="Alerts /incidents" tone="text-[var(--bad)]" />
          </div>
        </div>
        <p className="relative max-w-md text-sm text-nav-muted">Upload an OpenAPI spec, keep the credential encrypted, and wire its actions into workflows that run on your own hardware.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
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

function FlowNode({ kicker, title, detail, accent, tone }: { kicker: string; title: string; detail: string; accent?: boolean; tone?: string }) {
  return (
    <div className={`rounded-lg border bg-white/[0.03] backdrop-blur-sm ${accent ? "border-[var(--ember)] shadow-[0_0_0_3px_rgb(255_98_36/0.15)]" : "border-nav-line"}`}>
      <p className={`border-b border-nav-line px-3 py-1.5 text-[10px] tracking-[0.09em] uppercase ${accent ? "text-[var(--ember)]" : (tone ?? "text-nav-muted")}`}>{kicker}</p>
      <div className="px-3 py-2">
        <p className="text-[13px] text-nav-ink">{title}</p>
        <p className="mt-0.5 truncate text-[11px] text-nav-muted">{detail}</p>
      </div>
    </div>
  );
}

function Wire() {
  return <div className="mx-auto h-6 w-px bg-nav-muted/50" />;
}
