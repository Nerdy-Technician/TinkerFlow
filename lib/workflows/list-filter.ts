import { inFolder } from "./folders";

export type ListFilter = {
  folder: string | null;
  apps: string[];
  trigger: string;
  tag: string;
  status: "all" | "failed" | "succeeded" | "never";
  query: string;
  empty?: boolean;
};

type Filterable = { name: string; trigger: string; folder?: string; tags?: string[]; apps: { id: string; name: string }[]; lastStatus: string | null; template?: boolean; stepCount?: number };

export function filterWorkflows<T extends Filterable>(rows: T[], filter: ListFilter): T[] {
  const needle = filter.query.trim().toLowerCase();
  return rows.filter((row) => {
    if (!inFolder(row.folder ?? "", filter.folder)) return false;
    if (!filter.apps.every((app) => row.apps.some((item) => item.id === app))) return false;
    if (filter.trigger === "template" ? !row.template : filter.trigger !== "all" && row.trigger !== filter.trigger) return false;
    if (filter.tag && !(row.tags ?? []).includes(filter.tag)) return false;
    if (filter.empty && (row.stepCount ?? 0) > 0) return false;
    if (filter.status === "never" ? row.lastStatus !== null : filter.status !== "all" && row.lastStatus !== filter.status) return false;
    if (!needle) return true;
    return `${row.name} ${row.folder ?? ""} ${(row.tags ?? []).join(" ")} ${row.apps.map((app) => app.name).join(" ")}`.toLowerCase().includes(needle);
  });
}
