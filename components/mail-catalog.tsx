"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppMark } from "./app-mark";
import { Icon } from "./ui";

type MailCard = {
  id: string;
  kind: "smtp" | "webhook";
  name: string;
  server: string;
  hint: string;
  iconSrc: string;
  installed: number;
  group: string;
  choice: string;
};

export function MailCatalog({ apps }: { apps: MailCard[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "smtp" | "webhook">("all");
  const [picker, setPicker] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const shown = apps.filter((app) => {
    if (kind !== "all" && app.kind !== kind) return false;
    return !needle || `${app.name} ${app.server} ${app.group} ${app.choice}`.toLowerCase().includes(needle);
  });
  const cards = useMemo(() => collapse(shown), [shown]);
  const open = cards.find((card) => card.key === picker) ?? null;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-72">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search servers" aria-label="Search mail and webhooks" className="field pl-8" />
        </div>
        <div className="flex gap-1">
          {(
            [
              ["all", "All"],
              ["smtp", "SMTP"],
              ["webhook", "Webhooks"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className={`btn btn-sm ${kind === id ? "btn-primary" : ""}`} onClick={() => setKind(id)}>
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto font-mono text-xs text-muted">
          {cards.length} / {apps.length}
        </span>
      </div>
      {(
        [
          { id: "smtp" as const, title: "SMTP servers" },
          { id: "webhook" as const, title: "Webhooks" },
        ] as const
      )
        .filter((group) => kind === "all" || kind === group.id)
        .map((group) => {
          const items = cards.filter((card) => card.kind === group.id);
          return (
            <section key={group.id} className="grid gap-2">
              <h2 className="text-sm font-semibold">{group.title}</h2>
              {items.length === 0 ? <p className="hint">Nothing matches.</p> : null}
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {items.map((card) => (
                  <li key={card.key}>
                    {card.apps.length > 1 ? (
                      <button type="button" onClick={() => setPicker(card.key)} className="group panel flex h-full w-full flex-col text-left transition-colors hover:border-line-strong">
                        <CardBody card={card} />
                      </button>
                    ) : (
                      <Link href={`/integrations/mail/${card.apps[0]!.id}`} className="group panel flex h-full flex-col transition-colors hover:border-line-strong">
                        <CardBody card={card} />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      {open ? <ServerPicker card={open} onClose={() => setPicker(null)} /> : null}
    </div>
  );
}

function CardBody({ card }: { card: FamilyCard }) {
  const installed = card.apps.reduce((sum, app) => sum + app.installed, 0);
  return (
    <>
      <span className="flex items-start gap-3 p-4">
        <AppMark src={card.iconSrc} name={card.name} className="h-10 w-10" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold group-hover:text-ember">{card.name}</span>
          <span className="mt-0.5 block truncate font-mono text-[11px] text-muted">{card.apps.length > 1 ? `${card.apps.length} servers` : card.apps[0]!.server}</span>
        </span>
      </span>
      <span className="mt-auto flex items-center gap-2 border-t border-line px-4 py-2 text-[11px] text-muted">
        <span className="truncate">{card.kind === "smtp" ? "SMTP AUTH" : "Incoming webhook"}</span>
        <span className="ml-auto shrink-0 font-mono text-ink">{installed > 0 ? `${installed} added` : card.apps.length > 1 ? "Choose" : "Add"}</span>
      </span>
    </>
  );
}

function ServerPicker({ card, onClose }: { card: FamilyCard; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const items = card.apps.filter((app) => !needle || `${app.choice} ${app.name} ${app.server}`.toLowerCase().includes(needle));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mail-server-title"
        className="panel grid max-h-[min(32rem,80vh)] w-full max-w-md grid-rows-[auto_auto_1fr] overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-head">
          <h2 id="mail-server-title" className="panel-title">
            Which {card.name}?
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
        {card.apps.length > 6 ? (
          <div className="px-3 pt-3">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search servers" aria-label={`Search ${card.name} servers`} className="field" />
          </div>
        ) : null}
        <ul className="grid content-start gap-1 overflow-y-auto p-2">
          {items.length === 0 ? <li className="hint px-2 py-3">Nothing matches.</li> : null}
          {items.map((app) => (
            <li key={app.id}>
              <Link href={`/integrations/mail/${app.id}`} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-sunken">
                <AppMark src={app.iconSrc} name={app.choice} className="h-8 w-8" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{app.choice}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">{app.server}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

type FamilyCard = {
  key: string;
  kind: MailCard["kind"];
  name: string;
  iconSrc: string;
  apps: MailCard[];
};

function collapse(apps: MailCard[]): FamilyCard[] {
  const cards: FamilyCard[] = [];
  const index = new Map<string, FamilyCard>();
  for (const app of apps) {
    const key = app.group ? `${app.kind}:${app.group}` : app.id;
    const existing = index.get(key);
    if (existing) {
      existing.apps.push(app);
      continue;
    }
    const card: FamilyCard = { key, kind: app.kind, name: app.group || app.name, iconSrc: app.iconSrc, apps: [app] };
    index.set(key, card);
    cards.push(card);
  }
  return cards;
}
