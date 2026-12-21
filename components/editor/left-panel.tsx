import type { CallableWorkflow } from "./workflow-io";
import type { TemplateContext } from "@/lib/runner/template";
import { ExpressionTester } from "./expression-tester";
import { BuiltinMark } from "./catalog";
import { Fragment, useState } from "react";
import type { OperationChoice, TriggerType } from "@/lib/workflows/types";
import { AppMark } from "../app-mark";
import { dragType, type DragPayload } from "../flow-canvas";
import { Icon, MethodBadge } from "../ui";
import { builtinLabels, builtinMarks, paletteGroups, triggerIcons, triggerLabel, triggerTiles, type BuiltinKind } from "./catalog";

function drag(payload: DragPayload) {
  return (event: React.DragEvent) => {
    event.dataTransfer.setData(dragType, JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "copy";
  };
}

export function LeftPanel({
  operations,
  trigger,
  variables,
  readOnly,
  onAction,
  onBuiltin,
  onTrigger,
  workflows = [],
  onWorkflow,
  previewScope = {},
}: {
  operations: OperationChoice[];
  trigger: TriggerType;
  variables: string[];
  readOnly: boolean;
  onAction: (operation: OperationChoice) => void;
  onBuiltin: (kind: BuiltinKind) => void;
  onTrigger: (trigger: TriggerType) => void;
  workflows?: CallableWorkflow[];
  onWorkflow?: (workflow: CallableWorkflow) => void;
  previewScope?: TemplateContext;
}) {
  const [tab, setTab] = useState<"apps" | "vars">("apps");
  const [query, setQuery] = useState("");
  const [openApp, setOpenApp] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const needle = query.trim().toLowerCase();

  const apps = new Map<string, OperationChoice[]>();
  for (const operation of operations) {
    if (operation.hidden) continue;
    apps.set(operation.integrationId, [...(apps.get(operation.integrationId) ?? []), operation]);
  }
  const groups = paletteGroups
    .map((group) => ({ ...group, kinds: group.kinds.filter((kind) => !needle || `${builtinLabels[kind]} ${group.label}`.toLowerCase().includes(needle)) }))
    .filter((group) => group.kinds.length > 0);
  const callable = workflows.filter((workflow) => ((workflow.inputs ?? []).length > 0 || (workflow.outputs ?? []).length > 0) && (!needle || workflow.name.toLowerCase().includes(needle)));
  const toggle = (id: string) => setCollapsed((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-line bg-surface lg:w-64 lg:border-r lg:border-b-0">
      {tab === "apps" ? (
        <>
          <div className="p-3 pb-2">
            <div className="relative">
              <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps and actions" aria-label="Search apps and actions" className="field pl-8" />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
            {needle ? null : (
              <section className="mb-4">
                <p className="eyebrow mb-2">Triggers</p>
                <div className="grid grid-cols-4 gap-2">
                  {triggerTiles.map((item) => (
                    <button
                      key={item}
                      type="button"
                      disabled={readOnly}
                      onClick={() => onTrigger(item)}
                      title={`Start with: ${triggerLabel(item)}`}
                      aria-label={`Start with ${triggerLabel(item)}`}
                      aria-pressed={trigger === item}
                      className={`flex aspect-square items-center justify-center rounded-full border-2 transition-colors disabled:opacity-50 ${trigger === item ? "border-ember bg-ember/10 text-ember" : "border-line-strong text-muted hover:border-muted hover:text-ink"}`}
                    >
                      <Icon name={triggerIcons[item]} className="h-4.5 w-4.5" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            {needle ? null : <p className="mb-2 text-[13px] font-semibold">What happens next?</p>}
            {groups.filter((group) => group.id === "ai").map((group) => (
              <PaletteGroup key={group.id} group={group} open={!collapsed.includes(group.id) || Boolean(needle)} onToggle={() => toggle(group.id)} readOnly={readOnly} onBuiltin={onBuiltin} />
            ))}
            <section className="mb-4">
              <p className="eyebrow mb-1.5">Apps</p>
              {apps.size === 0 ? <p className="text-xs text-muted">Install an app from the store to get its actions here.</p> : null}
              {[...apps.entries()].map(([appId, actions]) => {
                const name = actions[0]?.integrationName ?? "App";
                const matching = needle ? actions.filter((action) => name.toLowerCase().includes(needle) || matches(action, needle)) : actions;
                if (needle && matching.length === 0) return null;
                const expanded = openApp === appId || (needle.length > 0 && matching.length <= 12);
                const ordered = [...matching.filter((action) => action.featured), ...matching.filter((action) => !action.featured)];
                return (
                  <div key={appId}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpenApp(openApp === appId ? null : appId)}
                      className={`flex h-10 w-full items-center gap-2.5 rounded-md px-1.5 text-left text-[13px] hover:bg-sunken ${expanded ? "bg-sunken" : ""}`}
                    >
                      <AppMark src={actions[0]?.iconSrc} name={name} className="h-7 w-7" />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <span className="font-mono text-[10.5px] text-muted">{matching.length}</span>
                    </button>
                    {expanded ? (
                      <div className="mb-1 ml-5 grid gap-px border-l border-line py-1 pl-1.5">
                        {ordered.map((action, position) => (
                          <Fragment key={action.id}>
                            {position === 0 && action.featured ? <p className="eyebrow px-1.5 pt-0.5">Featured</p> : null}
                            {position > 0 && ordered[position - 1]?.featured && !action.featured ? <p className="eyebrow px-1.5 pt-1.5">All actions</p> : null}
                            <button
                              type="button"
                              disabled={readOnly}
                              draggable={!readOnly}
                              onDragStart={drag({ kind: "action", operationId: action.id })}
                              onClick={() => onAction(action)}
                              title={[action.description, `${action.method} ${action.path}`].filter(Boolean).join("\n")}
                              className="group flex min-w-0 cursor-grab items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-ember/10 disabled:cursor-default"
                            >
                              <MethodBadge method={action.method} />
                              <span className="truncate group-hover:text-ember">{action.label || action.summary || action.path}</span>
                            </button>
                          </Fragment>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>
            {groups.filter((group) => group.id !== "ai").map((group) => (
              <PaletteGroup key={group.id} group={group} open={!collapsed.includes(group.id) || Boolean(needle)} onToggle={() => toggle(group.id)} readOnly={readOnly} onBuiltin={onBuiltin} />
            ))}
            {callable.length > 0 ? (
              <section className="mb-4">
                <p className="eyebrow mb-1.5" title="Workflows that declare inputs or outputs">
                  Your workflows
                </p>
                <div className="grid gap-px">
                  {callable.map((workflow) => (
                    <button
                      key={workflow.id}
                      type="button"
                      disabled={readOnly}
                      onClick={() => onWorkflow?.(workflow)}
                      title={[`Inputs: ${(workflow.inputs ?? []).map((field) => field.name).join(", ") || "none"}`, `Outputs: ${(workflow.outputs ?? []).map((field) => field.name).join(", ") || "every step"}`].join("\n")}
                      className="group flex min-w-0 items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-ember/10 disabled:cursor-default"
                    >
                      <BuiltinMark kind="workflow" className="h-5 w-5" />
                      <span className="truncate group-hover:text-ember">{workflow.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <ExpressionTester scope={previewScope} />
          <p className="eyebrow mb-2">Use in any field</p>
          <p className="hint mb-3">Click to copy. Paste into an input, a condition, or a code step.</p>
          <div className="flex flex-wrap gap-1">
            {variables.map((variable) => (
              <button key={variable} type="button" className="token" onClick={() => navigator.clipboard?.writeText(variable)} title="Copy">
                {variable}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid shrink-0 grid-cols-2 border-t border-line text-[13px]">
        {(["apps", "vars"] as const).map((item) => (
          <button key={item} type="button" onClick={() => setTab(item)} className={`h-10 border-t-2 ${tab === item ? "border-ember font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {item === "apps" ? "Apps" : "Vars"}
          </button>
        ))}
      </div>
    </aside>
  );
}

function matches(action: OperationChoice, needle: string) {
  return [action.method, action.path, action.operationId, action.summary, action.label, action.description].join(" ").toLowerCase().includes(needle);
}

function PaletteGroup({
  group,
  open,
  onToggle,
  readOnly,
  onBuiltin,
}: {
  group: { id: string; label: string; hint: string; kinds: BuiltinKind[] };
  open: boolean;
  onToggle: () => void;
  readOnly: boolean;
  onBuiltin: (kind: BuiltinKind) => void;
}) {
  return (
    <section className="mb-3">
      <button type="button" onClick={onToggle} aria-expanded={open} title={group.hint} className="mb-1 flex w-full items-center gap-1.5 text-left">
        <Icon name="back" className={`h-3 w-3 text-muted transition-transform ${open ? "-rotate-90" : "rotate-180"}`} />
        <span className="eyebrow">{group.label}</span>
        <span className="ml-auto font-mono text-[10.5px] text-muted">{group.kinds.length}</span>
      </button>
      {open ? (
        <div className="grid grid-cols-2 gap-1">
          {group.kinds.map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={readOnly}
              draggable={!readOnly}
              onDragStart={drag({ kind: "builtin", builtin: kind })}
              onClick={() => onBuiltin(kind)}
              aria-label={`Add ${builtinLabels[kind]}`}
              className="flex min-h-8 min-w-0 cursor-grab items-center gap-1.5 rounded-md border border-line px-1.5 py-1 text-left text-xs leading-tight hover:border-line-strong hover:bg-sunken disabled:cursor-default disabled:opacity-50"
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded" style={{ background: builtinMarks[kind].tone, color: "white" }}>
                <Icon name={builtinMarks[kind].icon} className="h-3 w-3" />
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{builtinLabels[kind]}</span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
