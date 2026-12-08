import Link from "next/link";
import { and, desc } from "drizzle-orm";
import { Pill, Section, timeAgo } from "@/components/ui";
import { auditCategories as categories, auditFilters } from "@/lib/audit-export";
import { requireAdminPage } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";

const pageSize = 50;
const tones: Record<string, "muted" | "ok" | "bad" | "warn" | "ember"> = {
  auth: "ok",
  user: "ember",
  account: "ember",
  settings: "warn",
  variable: "warn",
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ category?: string; actor?: string; page?: string }> }) {
  await requireAdminPage();
  const params = await searchParams;
  const { category, actor, filters } = auditFilters(params);
  const page = Math.max(0, Number(params.page) || 0);
  const rows = await getDb()
    .select()
    .from(auditEvents)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(auditEvents.createdAt))
    .limit(pageSize + 1)
    .offset(page * pageSize);
  const hasMore = rows.length > pageSize;
  const href = (next: { category?: string; page?: number }) => {
    const query = new URLSearchParams();
    if (next.category) query.set("category", next.category);
    if (actor) query.set("actor", actor);
    if (next.page) query.set("page", String(next.page));
    const text = query.toString();
    return `/settings/audit${text ? `?${text}` : ""}`;
  };

  const exportHref = (format: "csv" | "json") => {
    const query = new URLSearchParams({ format });
    if (category) query.set("category", category);
    if (actor) query.set("actor", actor);
    return `/api/audit/export?${query}`;
  };

  return (
    <Section title="Audit log" description="Sign-ins, user and policy changes, and edits to apps, credentials, workflows, and variables. Secret values are never recorded." flush>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <nav className="segmented" aria-label="Filter by category">
          <Link href={href({})} data-active={!category}>
            all
          </Link>
          {categories.map((item) => (
            <Link key={item} href={href({ category: item })} data-active={category === item}>
              {item}
            </Link>
          ))}
        </nav>
        <form className="ml-auto flex items-center gap-1.5">
          {category ? <input type="hidden" name="category" value={category} /> : null}
          <input name="actor" defaultValue={actor} placeholder="Filter by actor" aria-label="Filter by actor" className="field !h-7 w-44 !text-xs" />
          <button type="submit" className="btn btn-sm">
            Filter
          </button>
        </form>
        <a href={exportHref("csv")} className="btn btn-sm" download>
          Export CSV
        </a>
        <a href={exportHref("json")} className="btn btn-sm" download>
          Export JSON
        </a>
      </div>
      <div className="grid grid-cols-[7rem_minmax(0,12rem)_minmax(0,11rem)_minmax(0,1fr)] gap-3 border-b border-line bg-sunken/60 px-4 py-1.5">
        <span className="eyebrow">When</span>
        <span className="eyebrow">Actor</span>
        <span className="eyebrow">Action</span>
        <span className="eyebrow">Target · detail</span>
      </div>
      {rows.length === 0 ? <p className="px-4 py-6 text-[13px] text-muted">Nothing recorded yet.</p> : null}
      <ul>
        {rows.slice(0, pageSize).map((row) => {
          const group = row.action.split(".")[0] ?? "";
          const detail = Object.entries((row.detail ?? {}) as Record<string, unknown>)
            .map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
            .join("  ");
          return (
            <li key={row.id} className="grid grid-cols-[7rem_minmax(0,12rem)_minmax(0,11rem)_minmax(0,1fr)] items-center gap-3 border-b border-line px-4 py-1.5 text-xs last:border-b-0">
              <span className="text-muted" title={row.createdAt.toLocaleString()}>
                {timeAgo(row.createdAt)}
              </span>
              <span className="truncate">{row.actor}</span>
              <span>
                <Pill tone={tones[group] ?? "muted"}>{row.action}</Pill>
              </span>
              <span className="min-w-0 truncate">
                {row.target ? <span className="mr-2">{row.target}</span> : null}
                <span className="font-mono text-[11px] text-muted">{detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {page > 0 || hasMore ? (
        <div className="flex justify-between border-t border-line px-3 py-2">
          {page > 0 ? (
            <Link className="btn btn-sm" href={href({ category, page: page - 1 })}>
              Newer
            </Link>
          ) : (
            <span />
          )}
          {hasMore ? (
            <Link className="btn btn-sm" href={href({ category, page: page + 1 })}>
              Older
            </Link>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}
