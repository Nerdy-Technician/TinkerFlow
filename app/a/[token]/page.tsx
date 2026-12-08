import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { decideApproval } from "@/lib/actions/approvals";
import { getDb } from "@/lib/db/client";
import { approvals, runs, workflows } from "@/lib/db/schema";

export default async function ApprovalPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { token } = await params;
  const { notice } = await searchParams;
  const db = getDb();
  const [row] = await db.select().from(approvals).where(eq(approvals.token, token));
  if (!row) notFound();
  const [run] = await db.select().from(runs).where(eq(runs.id, row.runId));
  const [workflow] = run ? await db.select().from(workflows).where(eq(workflows.id, run.workflowId)) : [];

  return (
    <main className="mx-auto grid min-h-full max-w-md content-center gap-4 p-6">
      <p className="eyebrow">TinkerFlow</p>
      <h1 className="text-xl font-semibold">Approval</h1>
      <p className="text-sm text-muted">{workflow?.name ?? "A workflow"} is waiting on step {row.stepKey}.</p>
      {notice ? <p className="notice notice-ok">Recorded as {notice}. The run continues from this step.</p> : null}
      {row.status === "pending" ? (
        <form action={decideApproval} className="flex gap-2">
          <input type="hidden" name="token" value={token} />
          <button type="submit" name="decision" value="approved" className="btn btn-primary">
            Approve
          </button>
          <button type="submit" name="decision" value="rejected" className="btn">
            Reject
          </button>
        </form>
      ) : (
        <p className="notice">This link was already {row.status}.</p>
      )}
    </main>
  );
}
