"use client";

import Link from "next/link";
import { useState } from "react";
import { AppMark } from "./app-mark";
import { Icon } from "./ui";

export function AppLibrary({
  apps,
}: {
  apps: { id: string; name: string; baseUrl: string; authType: string; hasSecret: boolean; actionCount: number; iconSrc: string | null }[];
}) {
  const [query, setQuery] = useState("");
  const [setup, setSetup] = useState<"all" | "ready" | "setup">("all");
  const needle = query.trim().toLowerCase();
  const shown = apps.filter((app) => {
    const needsSetup = !app.baseUrl || (app.authType !== "none" && !app.hasSecret);
    if (setup === "ready" && needsSetup) return false;
    if (setup === "setup" && !needsSetup) return false;
    return !needle || `${app.name} ${app.baseUrl} ${app.authType}`.toLowerCase().includes(needle);
  });

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <div className="relative w-full max-w-72">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps" aria-label="Search integrations" className="field pl-8" />
        </div>
        <div className="flex gap-1" role="group" aria-label="App status">
          {(
            [
              ["all", "All"],
              ["ready", "Ready"],
              ["setup", "Needs setup"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" className={`btn btn-sm ${setup === value ? "border-ember text-ember" : ""}`} onClick={() => setSetup(value)}>
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {apps.length}
        </span>
      </div>
      {shown.length === 0 ? <p className="text-[13px] text-muted">No integrations match that search.</p> : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {shown.map((app) => {
          const needsSetup = !app.baseUrl || (app.authType !== "none" && !app.hasSecret);
          const kind = app.authType === "smtp" ? "Send mail" : app.authType === "webhook" ? "Notify" : `${app.actionCount} ${app.actionCount === 1 ? "action" : "actions"}`;
          return (
            <li key={app.id}>
              <Link href={`/integrations/${app.id}`} title={app.baseUrl || app.name} className="group panel flex h-full flex-col overflow-hidden transition-colors hover:border-ember">
                <span className="relative flex aspect-square items-center justify-center bg-sunken/50">
                  <AppMark src={app.iconSrc} name={app.name} className="h-16 w-16" />
                  <span className={`absolute top-2 right-2 h-2 w-2 rounded-full ${needsSetup ? "bg-warn" : "bg-ok"}`} title={needsSetup ? "Needs setup" : "Ready"} />
                </span>
                <span className="grid gap-0.5 border-t border-line px-2 py-2 text-center">
                  <span className="truncate text-[13px] font-medium group-hover:text-ember">{app.name}</span>
                  <span className="truncate text-[11px] text-muted">{kind}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
