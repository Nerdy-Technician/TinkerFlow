"use client";

import Link from "next/link";
import { useState } from "react";
import { credentialStatus, credentialStatusLabels, type CredentialStatus } from "@/lib/integrations/credential-status";
import { setupState } from "@/lib/integrations/setup";
import { AppMark } from "./app-mark";
import { Icon } from "./ui";

type LibraryApp = {
  id: string;
  name: string;
  baseUrl: string;
  authType: string;
  hasSecret: boolean;
  actionCount: number;
  workflowCount: number;
  credentialCount: number;
  authOptional: boolean;
  iconSrc: string | null;
  lastCall: { status: string; error: string | null; at: string } | null;
};

const tones = {
  ok: "bg-ok",
  bad: "bg-bad",
  warn: "bg-warn",
  muted: "bg-line-strong",
} as const;

function host(baseUrl: string) {
  try {
    const url = new URL(baseUrl);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return baseUrl;
  }
}

function statusTitle(status: CredentialStatus, app: LibraryApp) {
  const label = credentialStatusLabels[status].text;
  if (!app.lastCall || status === "missing" || status === "not-needed") return label;
  return `${label}. Last call ${app.lastCall.status} ${app.lastCall.at}${app.lastCall.error ? `: ${app.lastCall.error}` : ""}`;
}

export function AppLibrary({ apps }: { apps: LibraryApp[] }) {
  const [query, setQuery] = useState("");
  const [setup, setSetup] = useState<"all" | "ready" | "setup">("all");
  const needle = query.trim().toLowerCase();
  const rows = apps.map((app) => {
    const credential = credentialStatus(app);
    const ready = setupState(app) === "ready" && credential !== "rejected";
    return { ...app, credential, ready };
  });
  const waiting = rows.filter((app) => !app.ready).length;
  const shown = rows.filter((app) => {
    if (setup === "ready" && !app.ready) return false;
    if (setup === "setup" && app.ready) return false;
    return !needle || `${app.name} ${app.baseUrl} ${app.authType}`.toLowerCase().includes(needle);
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-72">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps" aria-label="Search integrations" className="field pl-8" />
        </div>
        <div className="segmented" role="group" aria-label="Setup status">
          <button type="button" data-active={setup === "all"} onClick={() => setSetup("all")}>
            All
          </button>
          <button type="button" data-active={setup === "ready"} onClick={() => setSetup("ready")}>
            Ready
          </button>
          <button type="button" data-active={setup === "setup"} onClick={() => setSetup("setup")}>
            Needs attention{waiting > 0 ? ` · ${waiting}` : ""}
          </button>
        </div>
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {apps.length}
        </span>
      </div>
      {shown.length === 0 ? <p className="text-[13px] text-muted">No integrations match.</p> : null}
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {shown.map((app) => {
          const label = credentialStatusLabels[app.credential];
          const kind = app.authType === "smtp" ? "Send mail" : app.authType === "webhook" ? "Notify" : `${app.actionCount} ${app.actionCount === 1 ? "action" : "actions"}`;
          const credentials = app.credentialCount + (app.hasSecret ? 1 : 0);
          return (
            <li key={app.id}>
              <Link href={`/integrations/${app.id}`} className="group panel flex h-full items-center gap-2.5 px-2.5 py-2 transition-colors hover:border-line-strong">
                <AppMark src={app.iconSrc} name={app.name} className="h-8 w-8" />
                <span className="grid min-w-0 flex-1">
                  <span className="truncate text-[13px] font-semibold group-hover:text-ember">{app.name}</span>
                  <span className="truncate text-[11px] text-muted" title={app.baseUrl}>
                    {app.baseUrl ? <span className="font-mono">{host(app.baseUrl)}</span> : <span className="text-warn">No base URL</span>}
                    {" · "}
                    {kind}
                    {app.workflowCount > 0 ? ` · ${app.workflowCount} workflow${app.workflowCount === 1 ? "" : "s"}` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted" title={statusTitle(app.credential, app)}>
                  <span className={`h-2 w-2 rounded-full ${tones[label.tone]}`} />
                  <span className="sr-only">{label.text}</span>
                  {credentials > 1 ? <span className="font-mono">{credentials}</span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        {(["working", "untested", "missing", "rejected"] as const).map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${tones[credentialStatusLabels[status].tone]}`} />
            {credentialStatusLabels[status].text}
          </span>
        ))}
      </p>
    </div>
  );
}
