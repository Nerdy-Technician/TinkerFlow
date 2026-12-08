"use client";

import Link from "next/link";
import { useState } from "react";
import { AppMark } from "./app-mark";
import { Icon, StatusBadge, type IconName } from "./ui";

export type WorkflowRow = {
  id: string;
  name: string;
  trigger: string;
  triggerDetail: string;
  stepCount: number;
  apps: { id: string; name: string; iconSrc: string | null }[];
  lastRun: { id: string; status: string; when: string; at: string } | null;
  runCount: number;
  folder?: string;
  tags?: string[];
  template?: boolean;
};

const filters = ["all", "manual", "webhook", "cron", "form", "error", "poll", "imap", "template"] as const;
const filterLabels: Record<(typeof filters)[number], string> = {
  all: "All",
  manual: "Manual",
  webhook: "Webhook",
  cron: "Schedule",
  form: "Form",
  error: "On error",
  poll: "App event",
  imap: "Email",
  template: "Templates",
};
const triggerIcons: Record<string, IconName> = { manual: "hand", webhook: "hook", cron: "clock", form: "upload", error: "bolt", poll: "history", imap: "hook" };
const columns = "md:grid-cols-[1.5rem_minmax(0,1fr)_10rem_9rem_5rem_8rem]";

export function WorkflowList({
  workflows,
  canEdit = false,
  deleteAction,
}: {
  workflows: WorkflowRow[];
  canEdit?: boolean;
  deleteAction?: (formData: FormData) => void | Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const needle = query.trim().toLowerCase();
  const shown = workflows.filter(
    (workflow) =>
      (filter === "all" || (filter === "template" ? workflow.template : workflow.trigger === filter)) &&
      (!needle || `${workflow.name} ${workflow.folder ?? ""} ${(workflow.tags ?? []).join(" ")} ${workflow.apps.map((app) => app.name).join(" ")}`.toLowerCase().includes(needle)),
  );

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="relative w-full max-w-64">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search workflows or apps"
            aria-label="Search workflows or apps"
            className="field pl-8"
          />
        </div>
        <select aria-label="Filter workflows" className="field w-auto" value={filter} onChange={(event) => setFilter(event.target.value as (typeof filters)[number])}>
          {filters.map((item) => (
            <option key={item} value={item}>
              {filterLabels[item]}
            </option>
          ))}
        </select>
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {workflows.length}
        </span>
        {canEdit && deleteAction && selected.length > 0 ? (
          <form action={deleteAction}>
            {selected.map((id) => (
              <input key={id} type="hidden" name="id" value={id} />
            ))}
            <button
              type="submit"
              className="btn btn-danger btn-sm"
              onClick={(event) => {
                if (!window.confirm(`Delete ${selected.length} workflow${selected.length === 1 ? "" : "s"} and their run history?`)) event.preventDefault();
              }}
            >
              Delete {selected.length}
            </button>
          </form>
        ) : null}
      </div>

      <div className={`hidden gap-4 border-b border-line bg-sunken/60 px-4 py-1.5 md:grid ${columns}`}>
        <span />
        <span className="eyebrow">Workflow</span>
        <span className="eyebrow">Trigger</span>
        <span className="eyebrow">Last run</span>
        <span className="eyebrow text-right">Runs</span>
        <span />
      </div>

      {shown.length === 0 ? <p className="px-4 py-6 text-[13px] text-muted">No workflows match.</p> : null}

      <ul>
        {shown.map((workflow) => (
          <li key={workflow.id} className="group relative border-b border-line last:border-b-0 hover:bg-sunken/50">
            <div className={`grid grid-cols-1 items-center gap-2 px-4 py-2.5 md:gap-4 ${columns}`}>
              {canEdit ? (
                <input
                  type="checkbox"
                  className="relative z-10 accent-[var(--ember)]"
                  aria-label={`Select ${workflow.name}`}
                  checked={selected.includes(workflow.id)}
                  onChange={(event) => setSelected((current) => (event.target.checked ? [...current, workflow.id] : current.filter((id) => id !== workflow.id)))}
                />
              ) : (
                <span className="hidden md:block" />
              )}
              <Link href={`/workflows/${workflow.id}`} className="flex min-w-0 items-center gap-3 after:absolute after:inset-0">
                <span className="flex shrink-0 -space-x-1.5">
                  {workflow.apps.length === 0 ? (
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-line-strong text-muted">
                      <Icon name="flow" className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    workflow.apps.slice(0, 3).map((app) => (
                      <span key={app.id} title={app.name} className="rounded-md ring-2 ring-surface">
                        <AppMark src={app.iconSrc} name={app.name} className="h-7 w-7" />
                      </span>
                    ))
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium group-hover:text-ember">{workflow.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {workflow.stepCount === 1 ? "1 step" : `${workflow.stepCount} steps`}
                    {workflow.folder ? ` · ${workflow.folder}` : ""}
                    {(workflow.tags ?? []).length > 0 ? ` · ${(workflow.tags ?? []).join(", ")}` : ""}
                    {workflow.template ? " · template" : ""}
                    {workflow.apps.length > 0 ? ` · ${workflow.apps.map((app) => app.name).join(", ")}` : ""}
                  </span>
                </span>
              </Link>
              <span className="flex min-w-0 items-center gap-2 text-[13px]">
                <Icon name={triggerIcons[workflow.trigger] ?? "bolt"} className="h-3.5 w-3.5 shrink-0 text-muted" />
                <span className="truncate">{filterLabels[workflow.trigger as keyof typeof filterLabels] ?? workflow.trigger}</span>
                {workflow.triggerDetail ? <code className="truncate rounded bg-sunken px-1 font-mono text-[11px] text-muted">{workflow.triggerDetail}</code> : null}
              </span>
              <span className="relative z-10 min-w-0 text-[13px]">
                {workflow.lastRun ? (
                  <Link href={`/workflows/${workflow.id}/runs/${workflow.lastRun.id}`} className="grid w-fit hover:underline" title={workflow.lastRun.at}>
                    <StatusBadge status={workflow.lastRun.status} />
                    <span className="pl-3 text-[11px] text-muted">{workflow.lastRun.when}</span>
                  </Link>
                ) : (
                  <span className="text-xs text-muted">Never run</span>
                )}
              </span>
              <Link href={`/workflows/${workflow.id}/runs`} className="relative z-10 font-mono text-xs text-muted hover:text-ink md:text-right">
                {workflow.runCount}
              </Link>
              <span className="relative z-10 flex justify-end gap-1">
                <a href={`/api/workflows/${workflow.id}/export`} className="btn btn-ghost btn-sm" title="Export workflow">
                  Export
                </a>
                {canEdit && deleteAction ? (
                  <form action={deleteAction}>
                    <input type="hidden" name="id" value={workflow.id} />
                    <button
                      type="submit"
                      className="btn btn-ghost btn-sm hover:!text-bad"
                      title="Delete workflow"
                      onClick={(event) => {
                        if (!window.confirm(`Delete ${workflow.name} and its run history?`)) event.preventDefault();
                      }}
                    >
                      Delete
                    </button>
                  </form>
                ) : null}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
