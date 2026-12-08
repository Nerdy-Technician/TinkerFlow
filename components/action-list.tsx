"use client";

import { useMemo, useState } from "react";
import { describeActions } from "@/lib/actions/describe";
import { hideNoisyOperations, setOperationHidden } from "@/lib/actions/integrations";
import { Icon, MethodBadge } from "./ui";

export type ActionRow = { id: string; method: string; path: string; summary: string; operationId: string; hidden?: boolean; label?: string; description?: string; featured?: boolean };

export function ActionList({ actions, integrationId, canEdit = false }: { actions: ActionRow[]; integrationId?: string; canEdit?: boolean }) {
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("all");
  const [visibility, setVisibility] = useState<"shown" | "hidden" | "all">("shown");
  const [selectedId, setSelectedId] = useState("");
  const methods = useMemo(() => [...new Set(actions.map((action) => action.method.toUpperCase()))], [actions]);
  const needle = query.trim().toLowerCase();
  const shown = actions.filter((action) => {
    if (visibility === "shown" && action.hidden) return false;
    if (visibility === "hidden" && !action.hidden) return false;
    if (method !== "all" && action.method.toUpperCase() !== method) return false;
    if (!needle) return true;
    return `${action.path} ${action.summary} ${action.operationId} ${action.label ?? ""} ${action.description ?? ""}`.toLowerCase().includes(needle);
  });

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="relative w-full max-w-72">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search path, summary, or id" aria-label="Search actions" className="field pl-8" />
        </div>
        <div className="segmented" role="group" aria-label="Filter by method">
          <button type="button" data-active={method === "all"} onClick={() => setMethod("all")}>
            All
          </button>
          {methods.map((item) => (
            <button key={item} type="button" data-active={method === item} onClick={() => setMethod(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Shown or hidden">
          <button type="button" data-active={visibility === "shown"} onClick={() => setVisibility("shown")}>
            Shown
          </button>
          <button type="button" data-active={visibility === "hidden"} onClick={() => setVisibility("hidden")}>
            Hidden
          </button>
        </div>
        {canEdit && integrationId ? (
          <form action={hideNoisyOperations}>
            <input type="hidden" name="id" value={integrationId} />
            <button type="submit" className="btn btn-sm">
              Hide noisy
            </button>
          </form>
        ) : null}
        {canEdit && integrationId && actions.some((action) => !action.hidden && !action.label) ? (
          <form action={describeActions}>
            <input type="hidden" name="id" value={integrationId} />
            <button type="submit" className="btn btn-sm" title="Ask Claude to name and describe actions that have no name yet">
              Name with AI
            </button>
          </form>
        ) : null}
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {actions.length}
        </span>
      </div>
      {shown.length === 0 ? <p className="p-4 text-[13px] text-muted">{actions.length === 0 ? "This spec did not include any operations." : "No actions match."}</p> : null}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ul className="max-h-[36rem] overflow-auto border-line lg:border-r">
          {shown.map((action) => {
            const active = (selectedId || shown[0]?.id) === action.id;
            return (
              <li key={action.id}>
                <button type="button" className={`grid w-full grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-3 border-b border-line px-4 py-2 text-left ${active ? "bg-ember/10" : "hover:bg-sunken/50"}`} onClick={() => setSelectedId(action.id)}>
                  <MethodBadge method={action.method} />
                  <span className="min-w-0">
                    {action.label ? (
                      <>
                        <span className="flex items-center gap-1.5 truncate text-xs font-medium">
                          {action.label}
                          {action.featured ? <span className="font-mono text-[9.5px] text-ember">featured</span> : null}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-muted">{action.path}</span>
                      </>
                    ) : (
                      <>
                        <span className="block truncate font-mono text-xs">{action.path}</span>
                        <span className="block truncate text-xs text-muted">{action.summary || action.operationId}</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <ActionDetail action={shown.find((action) => action.id === (selectedId || shown[0]?.id)) ?? null} integrationId={integrationId} canEdit={canEdit} />
      </div>
    </section>
  );
}

function ActionDetail({ action, integrationId, canEdit }: { action: ActionRow | null; integrationId?: string; canEdit: boolean }) {
  if (!action) return <aside className="p-4 text-[13px] text-muted">Select an action.</aside>;
  const group = action.path.split("/").filter(Boolean)[0] ?? "root";
  return (
    <aside className="grid content-start gap-3 p-4">
      <div>
        <p className="eyebrow">{group}</p>
        <h3 className="mt-1 text-sm font-semibold">{action.label || action.summary || action.operationId}</h3>
        {action.description ? <p className="mt-1 text-[13px] text-muted">{action.description}</p> : null}
      </div>
      <p className="flex items-center gap-2">
        <MethodBadge method={action.method} />
        <span className="min-w-0 truncate font-mono text-xs">{action.path}</span>
      </p>
      <p className="font-mono text-[11px] text-muted">{action.operationId}</p>
      <p className="text-[13px] text-muted">{action.hidden ? "Hidden from the workflow picker." : "Shown in the workflow picker."}</p>
      {canEdit && integrationId ? (
        <form action={setOperationHidden}>
          <input type="hidden" name="id" value={action.id} />
          <input type="hidden" name="integrationId" value={integrationId} />
          <input type="hidden" name="hidden" value={action.hidden ? "false" : "true"} />
          <button type="submit" className="btn btn-sm">
            {action.hidden ? "Show in workflows" : "Hide from workflows"}
          </button>
        </form>
      ) : null}
    </aside>
  );
}
