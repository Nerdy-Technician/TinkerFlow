"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "./ui";

export type FormRow = {
  id: string;
  name: string;
  fields: string[];
  href: string;
  publicUrl: string;
};

export function FormCatalog({ forms }: { forms: FormRow[] }) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = forms.filter((form) => !needle || `${form.name} ${form.fields.join(" ")}`.toLowerCase().includes(needle));

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <div className="relative w-full max-w-64">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search forms" aria-label="Search forms" className="field pl-8" />
        </div>
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {forms.length}
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] gap-3 border-b border-line px-4 py-2 text-[11px] font-medium tracking-wide text-muted uppercase">
        <span>Form</span>
        <span>Fields</span>
        <span>Link</span>
      </div>
      <ul className="divide-y divide-line">
        {shown.length === 0 ? <li className="px-4 py-6 text-sm text-muted">No forms match.</li> : null}
        {shown.map((form) => (
          <li key={form.id} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
            <Link href={form.href} className="min-w-0 truncate text-sm font-medium hover:underline">
              {form.name}
            </Link>
            <p className="truncate text-xs text-muted">{form.fields.length > 0 ? form.fields.join(", ") : "One open field"}</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  void navigator.clipboard.writeText(form.publicUrl).then(() => {
                    setCopied(form.id);
                    window.setTimeout(() => setCopied((current) => (current === form.id ? "" : current)), 1500);
                  });
                }}
              >
                {copied === form.id ? "Copied" : "Copy link"}
              </button>
              <a href={form.publicUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
                Open
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
