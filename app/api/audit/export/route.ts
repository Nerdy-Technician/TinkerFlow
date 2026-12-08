import { and, desc } from "drizzle-orm";
import { recordAudit } from "@/lib/audit";
import { auditFilters, toCsv } from "@/lib/audit-export";
import { hasRole } from "@/lib/auth/roles";
import { sessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";

const MAX_ROWS = 50_000;

export async function GET(request: Request) {
  const user = await sessionUser();
  if (!user) return new Response(null, { status: 401 });
  if (!hasRole(user.role, "admin")) return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  const format = params.get("format") === "json" ? "json" : "csv";
  const { category, actor, filters } = auditFilters({ category: params.get("category") ?? undefined, actor: params.get("actor") ?? undefined });
  const rows = await getDb()
    .select({ createdAt: auditEvents.createdAt, actor: auditEvents.actor, action: auditEvents.action, target: auditEvents.target, detail: auditEvents.detail })
    .from(auditEvents)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(auditEvents.createdAt))
    .limit(MAX_ROWS);
  await recordAudit(user.email, "audit.exported", format, { category: category ?? null, actor: actor || null, rows: rows.length });
  const day = new Date().toISOString().slice(0, 10);
  const body = format === "json" ? JSON.stringify(rows, null, 2) : toCsv(rows);
  return new Response(body, {
    headers: {
      "Content-Type": format === "json" ? "application/json" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-${day}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}
