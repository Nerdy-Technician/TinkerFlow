import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { runs, workflows } from "@/lib/db/schema";
import { openForm } from "@/lib/forms/gate";
import { formResultMessage } from "@/lib/forms/present";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string; runId: string }> }) {
  const { token, runId } = await params;
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.webhookToken, token));
  if (!workflow || workflow.triggerType !== "form") return NextResponse.json({ error: "missing" }, { status: 404 });
  const gate = await openForm(workflow);
  if (gate.decision !== "allow") return NextResponse.json({ error: "closed" }, { status: 403 });
  const [run] = await db.select().from(runs).where(and(eq(runs.id, runId), eq(runs.workflowId, workflow.id)));
  if (!run) return NextResponse.json({ error: "missing" }, { status: 404 });
  const result = formResultMessage(run.status, run.responseBody);
  return NextResponse.json({ status: run.status, pending: result.pending, message: result.message });
}
