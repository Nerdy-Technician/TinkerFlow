import { ilike, like, type SQL } from "drizzle-orm";
import { auditEvents } from "./db/schema";

export const auditCategories = ["auth", "user", "account", "app", "workflow", "run", "variable", "settings", "runs", "credential", "approval", "keys", "audit", "tenant"] as const;

export type AuditRow = { createdAt: Date; actor: string; action: string; target: string; detail: unknown };

export function auditFilters(params: { category?: string; actor?: string }): { category?: string; actor: string; filters: SQL[] } {
  const category = auditCategories.find((item) => item === params.category);
  const actor = (params.actor ?? "").trim();
  const filters: SQL[] = [];
  if (category) filters.push(like(auditEvents.action, `${category}.%`));
  if (actor) filters.push(ilike(auditEvents.actor, `%${actor.replace(/[%_]/g, "\\$&")}%`));
  return { category, actor, filters };
}

function cell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: AuditRow[]): string {
  const lines = ["time,actor,action,target,detail"];
  for (const row of rows) {
    lines.push([row.createdAt.toISOString(), row.actor, row.action, row.target, JSON.stringify(row.detail ?? {})].map(cell).join(","));
  }
  return lines.join("\r\n");
}
