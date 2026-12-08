"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setAppIcon } from "@/lib/actions/integrations";
import { AppMark } from "./app-mark";

const sources = [
  { id: "dashboard", label: "Dashboard" },
  { id: "selfh", label: "selfh.st" },
  { id: "url", label: "URL" },
  { id: "upload", label: "Upload" },
] as const;

type SourceId = (typeof sources)[number]["id"];
type Hit = { name: string; slug: string; format: string; source: string; url: string };

export function IconPicker({ id, name, iconSrc }: { id: string; name: string; iconSrc: string | null }) {
  const router = useRouter();
  const [source, setSource] = useState<SourceId>("dashboard");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (source !== "dashboard" && source !== "selfh") return;
    const controller = new AbortController();
    const handle = setTimeout(() => {
      const params = new URLSearchParams({ source, q: query });
      fetch(`/api/icons/search?${params}`, { signal: controller.signal })
        .then((response) => response.json())
        .then((body: { icons?: Hit[]; error?: string }) => {
          setHits(body.icons ?? []);
          setNotice(body.error ?? null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setNotice("That catalog is unreachable.");
        });
    }, 200);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [source, query]);

  function save(data: FormData) {
    setNotice(null);
    startTransition(async () => {
      const result = await setAppIcon(data);
      setNotice(result.error ?? null);
      if (!result.error) router.refresh();
    });
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Icon</h2>
        {iconSrc ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={pending}
            onClick={() => {
              const data = new FormData();
              data.set("id", id);
              data.set("mode", "clear");
              save(data);
            }}
          >
            Remove
          </button>
        ) : null}
      </div>
      <div className="grid gap-3 p-4">
      <div className="flex items-center gap-3">
        <AppMark src={iconSrc} name={name} className="h-11 w-11" />
        <p className="hint">Shown on the app card, the actions panel, and canvas steps.</p>
      </div>
      <div className="segmented w-full">
        {sources.map((item) => (
          <button
            key={item.id}
            type="button"
            data-active={source === item.id}
            onClick={() => setSource(item.id)}
            className="flex-1 justify-center"
          >
            {item.label}
          </button>
        ))}
      </div>
      {source === "dashboard" || source === "selfh" ? (
        <div className="grid gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={source === "selfh" ? "Search selfh.st" : "Search Dashboard Icons"}
            className="field"
          />
          <div className="grid max-h-48 grid-cols-7 gap-1 overflow-auto rounded-md border border-line bg-sunken p-1.5">
            {hits.map((hit) => (
              <button
                key={`${hit.source}-${hit.slug}`}
                type="button"
                title={hit.name}
                disabled={pending}
                onClick={() => {
                  const data = new FormData();
                  data.set("id", id);
                  data.set("mode", "catalog");
                  data.set("source", hit.source);
                  data.set("slug", hit.slug);
                  data.set("format", hit.format);
                  save(data);
                }}
                className="grid place-items-center rounded-md border border-transparent p-1 hover:border-ember hover:bg-surface"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hit.url} alt={hit.name} loading="lazy" className="h-7 w-7 object-contain" />
              </button>
            ))}
          </div>
          <p className="hint">
            {source === "selfh" ? "Icons by selfh.st/icons (CC BY 4.0)." : "Icons from dashboardicons.com."}
          </p>
        </div>
      ) : null}
      {source === "url" ? (
        <form
          className="flex gap-2"
          action={(data) => {
            data.set("id", id);
            data.set("mode", "url");
            save(data);
          }}
        >
          <input name="url" placeholder="https://example.com/icon.svg" className="field min-w-0 flex-1" aria-label="Icon URL" />
          <button className="btn btn-primary" type="submit" disabled={pending}>
            Use URL
          </button>
        </form>
      ) : null}
      {source === "upload" ? (
        <form
          className="flex flex-wrap items-center gap-2"
          action={(data) => {
            data.set("id", id);
            data.set("mode", "upload");
            save(data);
          }}
        >
          <input name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="field min-w-0 flex-1" aria-label="Icon file" />
          <button className="btn btn-primary" type="submit" disabled={pending}>
            Upload
          </button>
        </form>
      ) : null}
      {notice ? <p className="notice notice-bad">{notice}</p> : null}
      </div>
    </section>
  );
}
