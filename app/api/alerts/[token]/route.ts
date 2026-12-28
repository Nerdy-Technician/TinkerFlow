import { timingSafeEqual } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { routeAlert } from "@/lib/alerts/route";
import { getDb } from "@/lib/db/client";
import { alertEvents, alertRoutes, tenants, workflows } from "@/lib/db/schema";
import { insertRunsForWorkflow } from "@/lib/runs/queue";
import { clientIp, hit, PUBLIC_LIMIT, PUBLIC_WINDOW_MS, tooManyRequests } from "@/lib/security/limits";
import { getSettings } from "@/lib/settings/store";

const MAX_BODY = 512 * 1024;

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// One address every monitoring tool can post to. Routes on the Alert inbox page decide which
// workflow each alert starts, and for which customer.
export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const limited = await hit(`alerts:${clientIp(request.headers)}`, PUBLIC_LIMIT, PUBLIC_WINDOW_MS);
  if (!limited.allowed) return tooManyRequests(limited.retryAfterSec);
  const settings = await getSettings();
  if (!settings.alertInboxToken || !sameToken(token, settings.alertInboxToken)) return Response.json({ error: "Unknown alert inbox" }, { status: 404 });
  const text = await request.text();
  if (text.length > MAX_BODY) return Response.json({ error: "Alerts must be 512 KB or smaller" }, { status: 413 });
  let body: unknown = {};
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { text };
    }
  }
  const url = new URL(request.url);
  const source = (url.searchParams.get("source") ?? request.headers.get("x-alert-source") ?? "").slice(0, 60);
  if (source && body && typeof body === "object" && !Array.isArray(body) && !("source" in body)) body = { ...(body as Record<string, unknown>), source };

  const db = getDb();
  const routes = await db.select().from(alertRoutes).orderBy(asc(alertRoutes.position), asc(alertRoutes.createdAt));
  const tenantRows = await db.select({ id: tenants.id, name: tenants.name, slug: tenants.slug }).from(tenants);
  const matched = routeAlert(body, routes, tenantRows);
  const workflowId = matched?.route.workflowId ?? (settings.alertFallbackWorkflowId || null);
  let runIds: string[] = [];
  let note = matched?.tenantNote ?? "";
  if (workflowId) {
    const [workflow] = await db.select({ tenantMode: workflows.tenantMode }).from(workflows).where(eq(workflows.id, workflowId));
    if (!workflow) note = "The routed workflow no longer exists.";
    else if (workflow.tenantMode !== "none" && matched?.route.tenantField.trim() && !matched.tenant) {
      // Never fan an alert about an unknown customer out to every tenant.
      note = `${matched.tenantNote} Nothing started.`;
    } else {
      // A workflow that doesn't run per tenant ignores the customer the route found.
      const tenantId = workflow.tenantMode === "none" ? undefined : (matched?.tenant?.id ?? undefined);
      const queued = await insertRunsForWorkflow(workflowId, { body }, "alert", undefined, tenantId);
      runIds = queued.map((run) => run.id);
      if (runIds.length === 0 && !note) note = "The workflow runs per tenant and no tenant matched.";
    }
  } else note = "No route matched and there's no fallback workflow.";
  await db.insert(alertEvents).values({
    source,
    payload: body as object,
    routeId: matched?.route.id ?? null,
    routeName: matched ? matched.route.name : workflowId ? "Fallback" : "",
    tenantId: matched?.tenant?.id ?? null,
    runIds,
    note,
  });
  return Response.json({ routed: matched?.route.name ?? (workflowId ? "fallback" : null), runs: runIds, note: note || undefined }, { status: 202 });
}
