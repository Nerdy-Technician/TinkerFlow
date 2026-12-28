import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { runSteps, runs, workflows } from "@/lib/db/schema";
import { processClaimedRun } from "@/lib/runs/process";
import { insertRunsForWorkflow } from "@/lib/runs/queue";
import { clientIp, hit, PUBLIC_LIMIT, PUBLIC_WINDOW_MS, tooManyRequests } from "@/lib/security/limits";
import { verifyWebhook } from "@/lib/webhooks/verify";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const limited = await hit(`pub:${token}:${clientIp(request.headers)}`, PUBLIC_LIMIT, PUBLIC_WINDOW_MS);
  if (!limited.allowed) return tooManyRequests(limited.retryAfterSec);
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.webhookToken, token));
  if (!workflow) return Response.json({ error: "Unknown webhook" }, { status: 404 });
  const text = await request.text();
  const rejected = verifyWebhook(request, text, { token, verify: workflow.webhookVerify, header: workflow.webhookHeader });
  if (rejected) return Response.json({ error: rejected }, { status: 401 });

  let body: unknown = {};
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Body must be JSON" }, { status: 400 });
    }
  }

  if (workflow.webhookResponse !== "step" || workflow.tenantMode === "each") {
    const queued = await insertRunsForWorkflow(workflow.id, { body }, "webhook");
    return Response.json({ runId: queued[0]?.id ?? null, runs: queued.map((run) => run.id) }, { status: 202 });
  }

  const [run] = await db
    .insert(runs)
    .values({ workflowId: workflow.id, status: "running", source: "webhook", startedAt: new Date(), triggerPayload: { body } })
    .returning();
  if (!run) return Response.json({ error: "Could not start the run" }, { status: 500 });
  await processClaimedRun(run.id);
  const [done] = await db.select().from(runs).where(eq(runs.id, run.id));
  if (done?.responseBody != null) {
    const payload = done.responseBody;
    const json = payload.trim().startsWith("{") || payload.trim().startsWith("[");
    return new Response(payload, {
      status: done.responseStatus ?? 200,
      headers: { "content-type": json ? "application/json" : "text/plain; charset=utf-8" },
    });
  }
  const steps = await db.select().from(runSteps).where(eq(runSteps.runId, run.id));
  const last = steps.at(-1);
  return Response.json(
    { runId: run.id, status: done?.status ?? "failed", error: done?.error ?? null, body: last?.responseBody ? safeJson(last.responseBody) : null },
    { status: done?.status === "failed" ? 500 : 200 },
  );
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
