"use client";

import Link from "next/link";
import { useState } from "react";
import { AppMark } from "./app-mark";
import { Icon } from "./ui";

export type StoreCard = {
  slug: string;
  name: string;
  category: string;
  summary: string;
  iconSrc: string;
  source: "published" | "hosted" | "inline";
  audience: string[];
  featured: number;
  installed: number;
  deprecated?: string;
};

const audienceFilters = [
  { id: "all", label: "All" },
  { id: "homelab", label: "Homelab" },
  { id: "msp", label: "MSP" },
  { id: "security", label: "Security" },
] as const;

const sourceLabels = { published: "public spec", hosted: "spec from your server", inline: "curated pack" } as const;

export function AppStore({ apps, categories }: { apps: StoreCard[]; categories: string[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [audience, setAudience] = useState<(typeof audienceFilters)[number]["id"]>("all");
  const needle = query.trim().toLowerCase();
  const shown = apps.filter(
    (app) =>
      (category === "all" || app.category === category) &&
      (audience === "all" || app.audience.includes(audience)) &&
      (!needle || `${app.name} ${app.summary} ${app.category}`.toLowerCase().includes(needle)),
  );
  const groups = categories.filter((item) => shown.some((app) => app.category === item));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-72">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${apps.length} apps`} aria-label="Search the app store" className="field pl-8" />
        </div>
        <div className="segmented" role="group" aria-label="Who it's for">
          {audienceFilters.map((item) => (
            <button key={item.id} type="button" data-active={audience === item.id} onClick={() => setAudience(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category" className="field !w-auto">
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <span className="ml-auto font-mono text-xs text-muted">
          {shown.length} / {apps.length}
        </span>
      </div>

      {shown.length === 0 ? <p className="text-[13px] text-muted">Nothing matches. Try a custom app with your own spec URL.</p> : null}

      {groups.map((group) => (
        <section key={group} className="grid gap-2">
          <h2 className="eyebrow">{group}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {shown
              .filter((app) => app.category === group)
              .map((app) => (
                <li key={app.slug}>
                  <Link href={`/integrations/store/${app.slug}`} className="group panel flex h-full items-start gap-3 p-3 transition-colors hover:border-line-strong">
                    <AppMark src={app.iconSrc} name={app.name} className="h-10 w-10" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold group-hover:text-ember">{app.name}</span>
                        {app.installed > 0 ? (
                          <span className="inline-flex h-4 items-center rounded border border-ok/30 bg-ok/10 px-1 font-mono text-[9.5px] text-ok">installed{app.installed > 1 ? ` ×${app.installed}` : ""}</span>
                        ) : null}
                        {app.featured > 0 ? (
                          <span className="inline-flex h-4 items-center rounded border border-ember/30 bg-ember/10 px-1 font-mono text-[9.5px] text-ember">curated · {app.featured}</span>
                        ) : null}
                        {app.deprecated ? <span className="inline-flex h-4 items-center rounded border border-line px-1 font-mono text-[9.5px] text-muted">legacy</span> : null}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{app.summary}</span>
                      <span className="mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
                        <span className={`h-1.5 w-1.5 rounded-full ${app.source === "hosted" ? "bg-warn" : "bg-ok"}`} />
                        {sourceLabels[app.source]}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
