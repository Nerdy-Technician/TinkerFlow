"use client";

import { useActionState, useState } from "react";
import { checkStoreApp, installStoreApp, type ProbeState } from "@/lib/actions/store";
import type { ProbeOutcome } from "@/lib/store/probe";
import { Icon } from "./ui";

const outcomeTone: Record<ProbeOutcome, string> = {
  found: "border-ok/30 bg-ok/10 text-ok",
  auth: "border-warn/30 bg-warn/10 text-warn",
  missing: "border-line bg-sunken text-muted",
  html: "border-line bg-sunken text-muted",
  not_spec: "border-line bg-sunken text-muted",
  error: "border-bad/30 bg-bad/10 text-bad",
};

export function StoreInstall({
  slug,
  kind,
  hostExample,
  version,
  defaultHeader,
  specNeedsAuth = false,
  cloud = false,
  canInstall,
}: {
  slug: string;
  kind: "published" | "hosted" | "custom" | "inline";
  hostExample: string;
  version?: { default: string; label: string };
  defaultHeader?: string;
  specNeedsAuth?: boolean;
  cloud?: boolean;
  canInstall: boolean;
}) {
  const [state, check, checking] = useActionState<ProbeState, FormData>(checkStoreApp, null);
  const [installing, setInstalling] = useState(false);
  const [showAuth, setShowAuth] = useState(specNeedsAuth);
  const [values, setValues] = useState({
    host: cloud && !/yourcompany|example/i.test(hostExample) ? hostExample : "",
    specPath: "",
    name: "",
    version: version?.default ?? "",
    headerName: defaultHeader ?? "Authorization",
    headerValue: "",
    allowPrivateNetwork: !cloud,
    saveHeader: true,
  });
  const text = (key: "host" | "specPath" | "name" | "version" | "headerName" | "headerValue") => ({
    value: values[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValues((current) => ({ ...current, [key]: event.target.value })),
  });
  const box = (key: "allowPrivateNetwork" | "saveHeader") => ({
    checked: values[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValues((current) => ({ ...current, [key]: event.target.checked })),
  });
  const result = state?.result;
  const fetchesFromHost = kind === "hosted" || kind === "custom";

  return (
    <form
      action={installStoreApp}
      onSubmit={(event) => {
        if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "install") setInstalling(true);
      }}
      className="panel"
    >
      <input type="hidden" name="slug" value={slug} />
      <div className="panel-head">
        <h2 className="panel-title">{kind === "custom" ? "Find and install" : "Install"}</h2>
        <span className="font-mono text-[10.5px] text-muted">{fetchesFromHost ? "spec from your server" : kind === "inline" ? "curated pack" : "public spec"}</span>
      </div>
      <div className="grid gap-4 p-4">
        <div className="grid gap-1.5">
          <label htmlFor="store-host" className="label">
            Your server
          </label>
          <input id="store-host" name="host" required placeholder={hostExample} autoComplete="url" className="field font-mono" {...text("host")} />
          <p className="hint">{fetchesFromHost ? "TinkerFlow reads the spec from this address, then calls the API here." : kind === "inline" ? "The pack includes its actions. They will call this address." : "The spec comes from the project. Actions will call this address."}</p>
        </div>
        {kind === "custom" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="store-spec-path" className="label">
                Spec path or URL
              </label>
              <input id="store-spec-path" name="specPath" placeholder="Leave empty to search common paths" className="field font-mono" {...text("specPath")} />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="store-name" className="label">
                Name
              </label>
              <input id="store-name" name="name" placeholder="From the spec title" className="field" {...text("name")} />
            </div>
          </div>
        ) : null}
        {version ? (
          <div className="grid gap-1.5">
            <label htmlFor="store-version" className="label">
              {version.label}
            </label>
            <input id="store-version" name="version" className="field w-40 font-mono" {...text("version")} />
            <p className="hint">Match the version you run so the actions line up.</p>
          </div>
        ) : null}
        <div className="flex items-start gap-2">
          <input id="store-private" name="allowPrivateNetwork" type="checkbox" className="mt-0.5 accent-[var(--ember)]" {...box("allowPrivateNetwork")} />
          <label htmlFor="store-private" className="text-[13px]">
            It runs on my private network
            <span className="hint block">Allows 10.x, 172.16–31.x, 192.168.x, and localhost. Link-local and cloud metadata stay blocked.</span>
          </label>
        </div>

        {fetchesFromHost ? (
          <div className="rounded-md border border-line">
            <button type="button" onClick={() => setShowAuth(!showAuth)} aria-expanded={showAuth} className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px]">
              <span>
                Auth header for reading the spec
                <span className="hint ml-2">{specNeedsAuth ? "needed for this app" : "only if the spec is protected"}</span>
              </span>
              <span className="text-xs text-muted">{showAuth ? "Hide" : "Add"}</span>
            </button>
            {showAuth ? (
              <div className="grid gap-3 border-t border-line p-3">
                <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
                  <div className="grid gap-1.5">
                    <label htmlFor="store-header-name" className="label">
                      Header
                    </label>
                    <input id="store-header-name" name="headerName" className="field font-mono" {...text("headerName")} />
                  </div>
                  <div className="grid gap-1.5">
                    <label htmlFor="store-header-value" className="label">
                      Value
                    </label>
                    <input id="store-header-value" name="headerValue" type="password" autoComplete="off" className="field font-mono" {...text("headerValue")} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input id="store-save-header" name="saveHeader" type="checkbox" className="accent-[var(--ember)]" {...box("saveHeader")} />
                  <label htmlFor="store-save-header" className="text-[13px]">
                    Also save it as the app&apos;s credential <span className="hint">encrypted, never shown again</span>
                  </label>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {state?.error ? <p className="notice notice-bad">{state.error}</p> : null}
        {result ? (
          <div className="grid gap-2 rounded-md border border-line bg-sunken/50 p-3" aria-live="polite">
            <p className={`text-[13px] font-medium ${result.ok ? "text-ok" : "text-bad"}`}>
              {result.ok ? `Spec found: ${result.summary?.title ?? ""} ${result.summary?.version ?? ""}` : "No usable spec yet"}
            </p>
            {result.summary ? (
              <p className="font-mono text-xs text-muted">
                {result.summary.openapi} · {result.summary.operations || result.summary.paths} {result.summary.operations ? "operations" : "paths (split across files)"}
              </p>
            ) : null}
            <ul className="grid gap-1">
              {result.attempts.map((attempt, index) => (
                <li key={`${attempt.url}-${index}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-2 text-xs">
                  <span className={`inline-flex h-5 items-center justify-center rounded border font-mono text-[10px] ${outcomeTone[attempt.outcome]}`}>{attempt.status ?? attempt.outcome}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-[11px]">{attempt.url}</span>
                    <span className="block text-muted">{attempt.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            {result.host ? (
              <p className={`text-xs ${result.host.reachable ? "text-ok" : "text-warn"}`}>
                Your server: {result.host.reachable ? "reachable" : "not reachable from TinkerFlow"} · {result.host.detail}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line bg-sunken/40 px-4 py-2.5">
        <button formAction={check} className="btn btn-sm" disabled={checking || installing}>
          <Icon name="search" className="h-3.5 w-3.5" />
          {checking ? "Checking…" : "Check"}
        </button>
        {canInstall ? (
          <button type="submit" value="install" className={`btn btn-sm ${result?.ok ? "btn-primary" : ""}`} disabled={installing || checking}>
            {installing ? "Installing…" : result?.ok ? "Install" : "Install anyway"}
          </button>
        ) : (
          <span className="hint">Editors can install apps.</span>
        )}
      </div>
    </form>
  );
}
