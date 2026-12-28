import type { ReactNode } from "react";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { getDb } from "@/lib/db/client";
import { clientIp, hit, PUBLIC_LIMIT, PUBLIC_WINDOW_MS } from "@/lib/security/limits";
import { portals, runs, workflows } from "@/lib/db/schema";
import { myRunsCookie, portalStatus, readMyRuns } from "@/lib/forms/my-runs";
import { safeFormNext } from "@/lib/forms/access";
import { openForm } from "@/lib/forms/gate";
import type { FormOptions } from "@/lib/workflows/types";

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getDb();
  const [portal] = await db.select().from(portals).where(eq(portals.token, token));
  if (!portal) notFound();
  const limited = await hit(`pub:${token}:${clientIp(await headers())}`, PUBLIC_LIMIT, PUBLIC_WINDOW_MS);
  if (!limited.allowed) {
    return <PortalShell name={portal.name} accent={portal.accent}><p className="notice notice-bad">Too many requests. Try again in {limited.retryAfterSec} seconds.</p></PortalShell>;
  }
  const gate = await openForm({ tenantId: portal.tenantId, formOptions: { access: portal.access } });
  if (gate.decision === "signin") redirect(`/login?next=${encodeURIComponent(safeFormNext(`/p/${token}`))}`);
  if (gate.decision === "closed") {
    return <PortalShell name={portal.name} accent={portal.accent}><p className="notice notice-bad">This app is limited to a tenant, and none is chosen yet.</p></PortalShell>;
  }
  if (gate.decision === "deny") {
    return <PortalShell name={portal.name} accent={portal.accent}><p className="notice notice-bad">You don&apos;t have access to this app.</p></PortalShell>;
  }
  const ids = Array.isArray(portal.formIds) ? portal.formIds.map(String) : [];
  const forms = ids.length === 0 ? [] : await db.select().from(workflows).where(inArray(workflows.id, ids));
  const ordered = ids.map((id) => forms.find((form) => form.id === id)).filter((form) => form && form.triggerType === "form");
  const formIds = ordered.map((form) => form!.id);
  const mine = readMyRuns((await cookies()).get(myRunsCookie)?.value);
  const who = [mine.length > 0 ? inArray(runs.id, mine) : undefined, gate.user ? eq(runs.startedBy, gate.user.email) : undefined].filter(Boolean);
  const recent =
    formIds.length > 0 && who.length > 0
      ? await db
          .select({ id: runs.id, status: runs.status, createdAt: runs.createdAt, workflowId: runs.workflowId })
          .from(runs)
          .where(and(inArray(runs.workflowId, formIds), or(...who)))
          .orderBy(desc(runs.createdAt))
          .limit(10)
      : [];

  return (
    <PortalShell name={portal.name} intro={portal.intro} accent={portal.accent}>
      {ordered.length === 0 ? <p className="text-[13px] text-muted">Nothing is available here yet.</p> : null}
      <ul className="grid gap-3">
        {ordered.map((form) => {
          if (!form) return null;
          const options = (form.formOptions ?? {}) as FormOptions;
          return (
            <li key={form.id}>
              <Link href={`/f/${form.webhookToken}`} className="panel block p-4 transition-colors hover:border-ember">
                <span className="block text-sm font-semibold">{options.title?.trim() || form.name}</span>
                <span className="mt-1 block text-[13px] text-muted">{options.intro || "Open this form."}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {recent.length > 0 ? (
        <section className="grid gap-2">
          <h2 className="eyebrow">Your requests</h2>
          <ul className="panel divide-y divide-line">
            {recent.map((run) => {
              const form = ordered.find((item) => item?.id === run.workflowId);
              if (!form) return null;
              const options = (form.formOptions ?? {}) as FormOptions;
              const status = portalStatus[run.status] ?? { text: run.status, tone: "muted" as const };
              return (
                <li key={run.id}>
                  <Link href={`/f/${form.webhookToken}/r/${run.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-sunken/50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{options.title?.trim() || form.name}</span>
                      <span className="block text-[11px] text-muted">{run.createdAt.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
                    </span>
                    <span className={`inline-flex items-center gap-1.5 text-xs ${toneText[status.tone]}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${toneDot[status.tone]}`} />
                      {status.text}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-muted">{gate.user ? "Requests you sent while signed in, and from this browser." : "Requests sent from this browser."}</p>
        </section>
      ) : null}
    </PortalShell>
  );
}

const toneText = { ok: "text-ok", bad: "text-bad", warn: "text-warn", muted: "text-muted" } as const;
const toneDot = { ok: "bg-ok", bad: "bg-bad", warn: "bg-warn pulse-dot", muted: "bg-muted" } as const;

function PortalShell({ name, intro, accent, children }: { name: string; intro?: string; accent: string; children: ReactNode }) {
  const mark = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(accent) ? accent : "var(--ember)";
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-xl content-start gap-6 px-6 py-16">
      <div className="h-1.5 w-16 rounded-full" style={{ background: mark }} />
      <div>
        <h1 className="text-xl font-semibold">{name}</h1>
        <p className="mt-1 text-[13px] text-muted">{intro || "Start a request."}</p>
      </div>
      {children}
    </main>
  );
}
