"use client";

import { useState } from "react";

export function AppDangerZone({
  id,
  name,
  sourceUrl,
  allowPrivateNetwork,
  replaceAction,
  deleteAction,
}: {
  id: string;
  name: string;
  sourceUrl: string | null;
  allowPrivateNetwork: boolean;
  replaceAction: (formData: FormData) => void | Promise<void>;
  deleteAction: (formData: FormData) => void | Promise<void>;
}) {
  const [source, setSource] = useState<"file" | "url">(sourceUrl ? "url" : "file");

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Spec and removal</h2>
      </div>
      {sourceUrl ? (
        <form action={replaceAction} className="grid gap-2 border-b border-line p-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="specUrl" value={sourceUrl} />
          {allowPrivateNetwork ? <input type="hidden" name="allowPrivateNetwork" value="on" /> : null}
          <p className="label">Spec source</p>
          <p className="code break-all !p-2">{sourceUrl}</p>
          <div className="flex justify-end">
            <button type="submit" className="btn btn-sm">
              Refresh from source
            </button>
          </div>
        </form>
      ) : null}
      <form action={replaceAction} className="grid gap-2 p-4">
        <p className="label">Replace spec</p>
        <p className="hint">Actions are matched by operationId, so workflow steps keep working. Actions a workflow still uses are never removed.</p>
        <input type="hidden" name="id" value={id} />
        <div className="segmented w-fit" role="radiogroup" aria-label="Replacement source">
          <button type="button" role="radio" aria-checked={source === "file"} data-active={source === "file"} onClick={() => setSource("file")}>
            JSON file
          </button>
          <button type="button" role="radio" aria-checked={source === "url"} data-active={source === "url"} onClick={() => setSource("url")}>
            URL
          </button>
        </div>
        {source === "file" ? (
          <input name="spec" type="file" accept=".json,.yaml,.yml,application/json,application/yaml" aria-label="New spec file" required className="field" />
        ) : (
          <div className="grid gap-2">
            <input name="specUrl" type="url" required defaultValue={sourceUrl ?? ""} placeholder="https://app.example.com/openapi.json" aria-label="Spec URL" className="field font-mono" />
            <div className="flex items-start gap-2">
              <input id="replace-private" name="allowPrivateNetwork" type="checkbox" defaultChecked={allowPrivateNetwork} className="mt-0.5 accent-[var(--ember)]" />
              <label htmlFor="replace-private" className="text-[13px]">
                The spec is on my private network
              </label>
            </div>
          </div>
        )}
        <div className="flex justify-end">
          <button type="submit" className="btn">
            Replace
          </button>
        </div>
      </form>
      <form
        action={deleteAction}
        onSubmit={(event) => {
          if (!window.confirm(`Delete ${name}? Its actions and credential go with it.`)) event.preventDefault();
        }}
        className="flex items-center justify-between gap-3 border-t border-line p-4"
      >
        <input type="hidden" name="id" value={id} />
        <p className="hint">Delete this app and its credential.</p>
        <button type="submit" className="btn btn-danger btn-sm">
          Delete app
        </button>
      </form>
    </section>
  );
}
