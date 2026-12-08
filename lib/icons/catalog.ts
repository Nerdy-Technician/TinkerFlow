import type { IconCatalog, IconFormat } from "./validate";

export type IconHit = {
  name: string;
  slug: string;
  format: IconFormat;
  source: IconCatalog;
};

type Cached = { at: number; items: IconHit[] };
const ttlMs = 60 * 60 * 1000;
const caches = new Map<IconCatalog, Cached>();

export async function searchIcons(source: IconCatalog, query: string): Promise<IconHit[]> {
  const items = await load(source);
  const needle = query.trim().toLowerCase();
  const matched = needle
    ? items.filter((item) => item.name.toLowerCase().includes(needle) || item.slug.includes(needle))
    : items;
  return matched.slice(0, 48);
}

async function load(source: IconCatalog): Promise<IconHit[]> {
  const cached = caches.get(source);
  if (cached && Date.now() - cached.at < ttlMs) return cached.items;
  const items = source === "dashboard" ? await loadDashboard() : await loadSelfh();
  caches.set(source, { at: Date.now(), items });
  return items;
}

async function loadDashboard(): Promise<IconHit[]> {
  const response = await fetch("https://dashboardicons.com/api/icons/search");
  if (!response.ok) throw new Error("Dashboard Icons is unreachable.");
  const rows = (await response.json()) as {
    name?: string;
    slug?: string;
    source?: string;
    data?: { base?: string };
  }[];
  return rows
    .filter((row) => row.source === "native" && row.slug && row.name)
    .map((row) => ({
      name: row.name as string,
      slug: row.slug as string,
      format: row.data?.base === "png" || row.data?.base === "webp" ? row.data.base : "svg",
      source: "dashboard" as const,
    }));
}

async function loadSelfh(): Promise<IconHit[]> {
  const response = await fetch("https://raw.githubusercontent.com/selfhst/icons/main/index.json");
  if (!response.ok) throw new Error("selfh.st icons are unreachable.");
  const rows = (await response.json()) as { Name?: string; Reference?: string; SVG?: string; PNG?: string }[];
  return rows
    .filter((row) => row.Name && row.Reference)
    .map((row) => ({
      name: row.Name as string,
      slug: row.Reference as string,
      format: row.SVG === "Yes" ? "svg" : row.PNG === "Yes" ? "png" : "webp",
      source: "selfh" as const,
    }));
}
