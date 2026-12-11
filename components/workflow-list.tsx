"use client";

import Link from "next/link";
import { useState } from "react";
import { folderTree, normalizeFolder, type FolderNode } from "@/lib/workflows/folders";
import { filterWorkflows, type ListFilter } from "@/lib/workflows/list-filter";
import { AppMark } from "./app-mark";
import { RunActivity } from "./run-activity";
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
  activity?: { day: string; succeeded: number; failed: number }[];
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
const columns = "md:grid-cols-[1.5rem_minmax(0,1fr)_10rem_9rem_5rem_8rem] xl:grid-cols-[1.5rem_minmax(0,1fr)_10rem_9rem_4.5rem_4rem_8rem]";

export function WorkflowList({
  workflows,
  canEdit = false,
  deleteAction,
  moveAction,
  initialStatus = "all",
  initialEmpty = false,
}: {
  workflows: WorkflowRow[];
  canEdit?: boolean;
  deleteAction?: (formData: FormData) => void | Promise<void>;
  moveAction?: (formData: FormData) => void | Promise<void>;
  initialStatus?: ListFilter["status"];
  initialEmpty?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [folder, setFolder] = useState<string | null>(null);
  const [apps, setApps] = useState<string[]>([]);
  const [tag, setTag] = useState("");
  const [status, setStatus] = useState<ListFilter["status"]>(initialStatus);
  const [empty, setEmpty] = useState(initialEmpty);
  const [selected, setSelected] = useState<string[]>([]);
  const [moveTo, setMoveTo] = useState("");
  const tree = folderTree(workflows.map((workflow) => workflow.folder ?? ""));
  const unfiled = workflows.filter((workflow) => !normalizeFolder(workflow.folder ?? "")).length;
  const allApps = [...new Map(workflows.flatMap((workflow) => workflow.apps).map((app) => [app.id, app])).values()].sort((left, right) => left.name.localeCompare(right.name));
  const allTags = [...new Set(workflows.flatMap((workflow) => workflow.tags ?? []))].sort();
  const shown = filterWorkflows(
    workflows.map((workflow) => ({ ...workflow, lastStatus: workflow.lastRun?.status ?? null })),
    { folder, apps, trigger: filter, tag, status, query, empty },
  );
  // Bulk actions only touch rows that are still visible after filtering.
  const chosen = selected.filter((id) => shown.some((workflow) => workflow.id === id));
  const filtering = folder !== null || apps.length > 0 || filter !== "all" || tag !== "" || status !== "all" || query.trim() !== "" || empty;
  const failing = workflows.filter((workflow) => workflow.lastRun?.status === "failed").length;
  const scheduled = workflows.filter((workflow) => workflow.trigger === "cron").length;
  const emptyCount = workflows.filter((workflow) => workflow.stepCount === 0).length;
  const totalRuns = workflows.reduce((sum, workflow) => sum + workflow.runCount, 0);
  const clear = () => {
    setQuery("");
    setFilter("all");
    setFolder(null);
    setApps([]);
    setTag("");
    setStatus("all");
    setEmpty(false);
  };
  const tiles = [
    { label: "Workflows", value: workflows.length, active: !filtering, onClick: clear },
    { label: "Failing", value: failing, tone: failing > 0 ? "text-bad" : "", active: status === "failed" && filter === "all" && !empty, onClick: () => { clear(); setStatus("failed"); } },
    { label: "Scheduled", value: scheduled, active: filter === "cron" && status === "all" && !empty, onClick: () => { clear(); setFilter("cron"); } },
    { label: "Empty", value: emptyCount, tone: emptyCount > 0 ? "text-warn" : "", active: empty && filter === "all" && status === "all", onClick: () => { clear(); setEmpty(true); } },
  ];

  return (
    <div className="grid gap-5">
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-5">
      {tiles.map((tile) => (
        <button key={tile.label} type="button" onClick={tile.onClick} aria-pressed={tile.active} className={`bg-surface px-4 py-3 text-left hover:bg-sunken/60 ${tile.active ? "!bg-ember/5 shadow-[inset_0_-2px_0_var(--ember)]" : ""}`}>
          <span className="eyebrow block">{tile.label}</span>
          <span className={`mt-1 block font-mono text-xl font-medium ${tile.tone ?? ""}`}>{tile.value}</span>
        </button>
      ))}
      <Link href="/runs" className="bg-surface px-4 py-3 hover:bg-sunken/60">
        <span className="eyebrow block">Runs</span>
        <span className="mt-1 block font-mono text-xl font-medium">{totalRuns}</span>
      </Link>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav className="panel grid gap-0.5 p-2" aria-label="Folders">
        <FolderButton label="All workflows" count={workflows.length} active={folder === null} onClick={() => setFolder(null)} icon="flow" />
        {tree.map((node) => (
          <FolderBranch key={node.path} node={node} depth={0} selected={folder} onSelect={setFolder} />
        ))}
        {unfiled > 0 && tree.length > 0 ? <FolderButton label="No folder" count={unfiled} active={folder === ""} onClick={() => setFolder("")} icon="apps" muted /> : null}
        {tree.length === 0 ? <p className="hint px-2 py-1.5">Select workflows and use Move to put them in folders. Nest them with a slash, like Customers / Acme.</p> : null}
      </nav>

    <section className="panel min-w-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="relative w-full max-w-56">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search workflows or apps"
            aria-label="Search workflows or apps"
            className="field pl-8"
          />
        </div>
        <details className="relative">
          <summary className={`field flex w-auto cursor-pointer list-none items-center gap-1.5 ${apps.length > 0 ? "!border-ember" : ""}`}>
            Apps{apps.length > 0 ? ` · ${apps.length}` : ""}
          </summary>
          <div className="absolute z-30 mt-1 grid max-h-72 w-60 gap-0.5 overflow-auto rounded-lg border border-line bg-surface p-1 shadow-lg">
            {allApps.length === 0 ? <p className="hint p-2">No workflow uses an app yet.</p> : null}
            {allApps.map((app) => (
              <label key={app.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-sunken">
                <input type="checkbox" className="accent-[var(--ember)]" checked={apps.includes(app.id)} onChange={(event) => setApps((current) => (event.target.checked ? [...current, app.id] : current.filter((id) => id !== app.id)))} />
                <AppMark src={app.iconSrc} name={app.name} className="h-5 w-5" />
                <span className="truncate">{app.name}</span>
              </label>
            ))}
          </div>
        </details>
        <select aria-label="Trigger" className="field w-auto" value={filter} onChange={(event) => setFilter(event.target.value as (typeof filters)[number])}>
          {filters.map((item) => (
            <option key={item} value={item}>
              {item === "all" ? "Any trigger" : filterLabels[item]}
            </option>
          ))}
        </select>
        {allTags.length > 0 ? (
          <select aria-label="Tag" className="field w-auto" value={tag} onChange={(event) => setTag(event.target.value)}>
            <option value="">Any tag</option>
            {allTags.map((item) => (
              <option key={item} value={item}>
                #{item}
              </option>
            ))}
          </select>
        ) : null}
        <select aria-label="Last run" className="field w-auto" value={status} onChange={(event) => setStatus(event.target.value as ListFilter["status"])}>
          <option value="all">Any last run</option>
          <option value="failed">Failing</option>
          <option value="succeeded">Succeeded</option>
          <option value="never">Never run</option>
        </select>
        <label className="flex items-center gap-1.5 text-[13px]">
          <input type="checkbox" className="accent-[var(--ember)]" checked={empty} onChange={(event) => setEmpty(event.target.checked)} />
          Empty only
        </label>
        {filtering ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
            Clear
          </button>
        ) : null}
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {workflows.length}
        </span>
      </div>
      {canEdit && chosen.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-ember/5 px-3 py-2">
          <span className="text-[13px] font-medium">{chosen.length} selected</span>
          {moveAction ? (
            <form action={moveAction} className="flex items-center gap-1.5">
              {chosen.map((id) => (
                <input key={id} type="hidden" name="id" value={id} />
              ))}
              <input name="folder" list="workflow-folders" value={moveTo} onChange={(event) => setMoveTo(event.target.value)} placeholder="Folder, e.g. Customers / Acme" aria-label="Move to folder" className="field !h-8 w-60" />
              <datalist id="workflow-folders">
                {[...new Set(workflows.map((workflow) => normalizeFolder(workflow.folder ?? "")).filter(Boolean))].map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              <button type="submit" className="btn btn-sm">
                {moveTo.trim() ? "Move" : "Remove from folder"}
              </button>
            </form>
          ) : null}
          {deleteAction ? (
            <form action={deleteAction} className="ml-auto">
              {chosen.map((id) => (
                <input key={id} type="hidden" name="id" value={id} />
              ))}
              <button
                type="submit"
                className="btn btn-danger btn-sm"
                onClick={(event) => {
                  if (!window.confirm(`Delete ${chosen.length} workflow${chosen.length === 1 ? "" : "s"} and their run history?`)) event.preventDefault();
                }}
              >
                Delete {chosen.length}
              </button>
            </form>
          ) : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected([])}>
            Cancel
          </button>
        </div>
      ) : null}

      <div className={`hidden gap-4 border-b border-line bg-sunken/60 px-4 py-1.5 md:grid ${columns}`}>
        <span />
        <span className="eyebrow">Workflow</span>
        <span className="eyebrow">Trigger</span>
        <span className="eyebrow">Last run</span>
        <span className="eyebrow hidden xl:block" title="Runs per day, last 14 days">
          14 days
        </span>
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
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium group-hover:text-ember">{workflow.name}</span>
                    {workflow.stepCount === 0 ? (
                      <span className="shrink-0 rounded border border-warn/40 bg-warn/10 px-1 font-mono text-[10px] text-warn" title="No steps yet. A run would do nothing.">
                        empty
                      </span>
                    ) : null}
                  </span>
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
              <span className="hidden xl:block">{workflow.activity ? <RunActivity days={workflow.activity} /> : null}</span>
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
    </div>
    </div>
  );
}

function FolderButton({ label, count, active, onClick, icon, depth = 0, muted = false }: { label: string; count: number; active: boolean; onClick: () => void; icon: IconName; depth?: number; muted?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      style={{ paddingLeft: `${0.5 + depth * 0.85}rem` }}
      className={`flex h-8 w-full items-center gap-2 rounded-md pr-2 text-left text-[13px] ${active ? "bg-ember/10 font-medium text-ember" : muted ? "text-muted hover:bg-sunken" : "hover:bg-sunken"}`}
    >
      <Icon name={icon} className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="font-mono text-[10.5px] text-muted">{count}</span>
    </button>
  );
}

function FolderBranch({ node, depth, selected, onSelect }: { node: FolderNode; depth: number; selected: string | null; onSelect: (path: string) => void }) {
  return (
    <>
      <FolderButton label={node.name} count={node.count} active={selected === node.path} onClick={() => onSelect(node.path)} icon="folder" depth={depth} />
      {node.children.map((child) => (
        <FolderBranch key={child.path} node={child} depth={depth + 1} selected={selected} onSelect={onSelect} />
      ))}
    </>
  );
}
