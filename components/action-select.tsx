"use client";

import { useMemo, useState } from "react";
import type { OperationChoice } from "@/lib/workflows/types";
import { MethodBadge } from "./ui";

export function ActionSelect({
  operations,
  value,
  integrationId,
  onIntegration,
  onChange,
}: {
  operations: OperationChoice[];
  value: string;
  integrationId?: string;
  onIntegration?: (id: string) => void;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [pickedApp, setPickedApp] = useState(integrationId || "");
  const needle = query.trim().toLowerCase();
  const apps = useMemo(() => {
    const grouped = new Map<string, string>();
    for (const operation of operations) grouped.set(operation.integrationId, operation.integrationName);
    return [...grouped.entries()];
  }, [operations]);
  const selected = operations.find((operation) => operation.id === value);
  const appId = pickedApp || integrationId || selected?.integrationId || "";
  const groups = useMemo(() => {
    const filtered = operations.filter((operation) => {
      if (appId && operation.integrationId !== appId) return false;
      if (operation.hidden && operation.id !== value) return false;
      if (!needle) return true;
      const tag = operation.tags.join(" ");
      return `${operation.method} ${operation.path} ${operation.summary} ${operation.label} ${operation.description} ${operation.operationId} ${tag}`.toLowerCase().includes(needle);
    });
    const grouped = new Map<string, OperationChoice[]>();
    // Featured actions get their own group at the top.
    for (const operation of filtered) {
      const name = operation.featured ? "Featured" : operation.tags[0] || operation.path.split("/").filter(Boolean)[0] || "Other";
      grouped.set(name, [...(grouped.get(name) ?? []), operation]);
    }
    return [...grouped.entries()].sort(([left], [right]) => (left === "Featured" ? -1 : right === "Featured" ? 1 : 0));
  }, [appId, needle, operations, value]);

  return (
    <div className="grid gap-1.5">
      {onIntegration ? (
        <select aria-label="App" className="field" value={appId} onChange={(event) => { setPickedApp(event.target.value); onIntegration(event.target.value); }}>
          <option value="">Choose an app</option>
          {apps.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      ) : null}
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this app's actions" aria-label="Search actions" className="field" />
      <div className="max-h-64 overflow-auto rounded-md border border-line">
        {groups.length === 0 ? <p className="px-2 py-3 text-xs text-muted">No actions match.</p> : null}
        {groups.map(([name, items]) => (
          <div key={name}>
            <p className="sticky top-0 bg-surface px-2 py-1 text-[11px] font-medium tracking-wide text-muted uppercase">{name}</p>
            {items.map((operation) => (
              <button
                key={operation.id}
                type="button"
                data-active={operation.id === value}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-black/5 data-[active=true]:bg-black/5 dark:hover:bg-white/5 dark:data-[active=true]:bg-white/5"
                onClick={() => onChange(operation.id)}
              >
                <MethodBadge method={operation.method} />
                {operation.label ? (
                  <span className="min-w-0 truncate" title={`${operation.method} ${operation.path}`}>
                    {operation.label}
                  </span>
                ) : (
                  <span className="min-w-0 truncate font-mono">{operation.path}</span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
