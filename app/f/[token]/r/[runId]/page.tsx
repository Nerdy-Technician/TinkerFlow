import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { FormResult } from "@/components/form-result";
import { getDb } from "@/lib/db/client";
import { runs, workflows } from "@/lib/db/schema";
import { safeFormNext } from "@/lib/forms/access";
import { openForm } from "@/lib/forms/gate";
import { formResultMessage } from "@/lib/forms/present";
import type { FormOptions } from "@/lib/workflows/types";

export default async function FormResultPage({ params }: { params: Promise<{ token: string; runId: string }> }) {
  const { token, runId } = await params;
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.webhookToken, token));
  if (!workflow || workflow.triggerType !== "form") notFound();
  const gate = await openForm(workflow);
  if (gate.decision === "signin") redirect(`/login?next=${encodeURIComponent(safeFormNext(`/f/${token}/r/${runId}`))}`);
  if (gate.decision !== "allow") notFound();
  const [run] = await db.select().from(runs).where(and(eq(runs.id, runId), eq(runs.workflowId, workflow.id)));
  if (!run) notFound();
  const options = (workflow.formOptions ?? {}) as FormOptions;
  const title = options.title?.trim() || workflow.name;
  const initial = formResultMessage(run.status, run.responseBody);

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-xl content-center gap-6 px-6 py-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wordmark.svg" alt="TinkerFlow" className="h-8 w-fit dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wordmark-white.svg" alt="" className="hidden h-8 w-fit dark:block" />
      <h1 className="text-xl font-semibold">{title}</h1>
      <FormResult token={token} runId={runId} waiting={options.success?.trim() || "The request is queued."} initial={initial} />
    </main>
  );
}
