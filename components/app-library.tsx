"use client";

import Link from "next/link";
import { useState } from "react";
import { setupState, type SetupState } from "@/lib/integrations/setup";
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
};

const stateLabel: Record<SetupState, { text: string; tone: string }> = {
  ready: { text: "Ready", tone: "border-ok/40 bg-ok/10 text-ok" },
  "no-url": { text: "No base URL", tone: "border-warn/50 bg-warn/10 text-warn" },
  "no-credential": { text: "Needs a credential", tone: "border-warn/50 bg-warn/10 text-warn" },
};

function host(baseUrl: string) {
  try {
    const url = new URL(baseUrl);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return baseUrl;
  }
}

export function AppLibrary({ apps }: { apps: LibraryApp[] }) {
  const [query, setQuery] = useState("");
  const [setup, setSetup] = useState<"all" | "ready" | "setup">("all");
  const needle = query.trim().toLowerCase();
  const rows = apps.map((app) => ({ ...app, state: setupState(app) }));
  const waiting = rows.filter((app) => app.state !== "ready").length;
  const shown = rows.filter((app) => {
    if (setup === "ready" && app.state !== "ready") return false;
    if (setup === "setup" && app.state === "ready") return false;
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
            Needs setup{waiting > 0 ? ` · ${waiting}` : ""}
          </button>
        </div>
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {apps.length}
        </span>
      </div>
      {shown.length === 0 ? <p className="text-[13px] text-muted">No integrations match.</p> : null}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {shown.map((app) => {
          const label = stateLabel[app.state];
          const kind = app.authType === "smtp" ? "Send mail" : app.authType === "webhook" ? "Notify" : `${app.actionCount} ${app.actionCount === 1 ? "action" : "actions"}`;
          return (
            <li key={app.id}>
              <Link href={`/integrations/${app.id}`} className="group panel flex h-full items-start gap-3 p-3 transition-colors hover:border-line-strong">
                <AppMark src={app.iconSrc} name={app.name} className="h-11 w-11" />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate text-[14px] font-semibold group-hover:text-ember">{app.name}</span>
                    <span className={`ml-auto shrink-0 rounded-full border px-2 py-px font-mono text-[10px] ${label.tone}`}>{label.text}</span>
                  </span>
                  <span className="truncate font-mono text-[11.5px] text-muted" title={app.baseUrl}>
                    {app.baseUrl ? host(app.baseUrl) : "Set the base URL to call it"}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                    <span>{kind}</span>
                    <span>
                      {app.workflowCount === 0 ? "Not used yet" : `Used in ${app.workflowCount} workflow${app.workflowCount === 1 ? "" : "s"}`}
                    </span>
                    {app.credentialCount > 0 ? <span>{app.credentialCount + (app.hasSecret ? 1 : 0)} credentials</span> : null}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
