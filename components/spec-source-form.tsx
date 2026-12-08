"use client";

import { useState } from "react";

export function SpecSourceForm({ action, error }: { action: (formData: FormData) => void | Promise<void>; error?: string }) {
  const [source, setSource] = useState<"file" | "url">("file");

  return (
    <form action={action} className="panel max-w-xl">
      <div className="grid gap-4 p-5">
        <div className="segmented w-fit" role="radiogroup" aria-label="Spec source">
          <button type="button" role="radio" aria-checked={source === "file"} data-active={source === "file"} onClick={() => setSource("file")}>
            JSON file
          </button>
          <button type="button" role="radio" aria-checked={source === "url"} data-active={source === "url"} onClick={() => setSource("url")}>
            URL
          </button>
        </div>
        {source === "file" ? (
          <div className="grid gap-1.5">
            <label htmlFor="spec" className="label">
              Spec file
            </label>
            <input id="spec" name="spec" type="file" accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml" required className="field" />
            <p className="hint">OpenAPI 3 or Swagger 2, as JSON or YAML. Each operation becomes an action.</p>
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="spec-url" className="label">
                Spec URL
              </label>
              <input id="spec-url" name="specUrl" type="url" required placeholder="https://app.example.com/openapi.json" className="field font-mono" />
              <p className="hint">JSON or YAML. If the spec is split into several files on the same site, TinkerFlow joins them.</p>
            </div>
            <div className="flex items-start gap-2">
              <input id="spec-private" name="allowPrivateNetwork" type="checkbox" defaultChecked className="mt-0.5 accent-[var(--ember)]" />
              <label htmlFor="spec-private" className="text-[13px]">
                The spec is on my private network
                <span className="hint block">Allows 10.x, 172.16–31.x, 192.168.x, and localhost. Link-local and cloud metadata stay blocked.</span>
              </label>
            </div>
          </div>
        )}
        {error ? <p className="notice notice-bad">{error}</p> : null}
      </div>
      <div className="flex justify-end border-t border-line px-5 py-3">
        <button className="btn btn-primary" type="submit">
          Import
        </button>
      </div>
    </form>
  );
}
