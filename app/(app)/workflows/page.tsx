import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkflowList } from "@/components/workflow-list";
import { EmptyState, Icon, Notices, PageBody, PageHeader, timeAgo } from "@/components/ui";
import { deleteWorkflows, importWorkflows, moveWorkflows } from "@/lib/actions/workflows";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { tenantMembers } from "@/lib/db/schema";
import { workflowVisible } from "@/lib/runs/pools";
import { getSettings } from "@/lib/settings/store";
import { listWorkflowSummaries } from "@/lib/workflows/queries";

export default async function WorkflowsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string; status?: string }> }) {
  const user = await currentUser();
  const settings = await getSettings();
  if (!settings.setupComplete) redirect("/setup");
  const { error, notice, status } = await searchParams;
  const canEdit = hasRole(user.role, "editor");
  const memberships = hasRole(user.role, "admin") ? [] : (await getDb().select().from(tenantMembers).where(eq(tenantMembers.userId, user.id))).map((row) => row.tenantId);
  const summaries = (await listWorkflowSummaries()).filter((workflow) => workflowVisible(workflow, memberships, hasRole(user.role, "admin")));
  const failing = summaries.filter((workflow) => workflow.lastRun?.status === "failed").length;
  const totalRuns = summaries.reduce((sum, workflow) => sum + workflow.runCount, 0);
  const scheduled = summaries.filter((workflow) => workflow.triggerType === "cron").length;
  const newButton = canEdit ? (
    <div className="flex flex-wrap items-center gap-2">
      <a href="/api/workflows/export" className="btn">
        Export
      </a>
      <form action={importWorkflows} className="flex items-center gap-2">
        <input name="file" type="file" accept="application/json,.json" aria-label="Workflow JSON file" required className="field max-w-48" />
        <button type="submit" className="btn">
          Import
        </button>
      </form>
      <Link href="/workflows/new" className="btn btn-primary">
        <Icon name="plus" className="h-3.5 w-3.5" />
        New workflow
      </Link>
    </div>
  ) : (
    <a href="/api/workflows/export" className="btn">
      Export
    </a>
  );

  return (
    <>
      <PageHeader title="Workflows" description="Runs wait in the queue until the worker is up." actions={newButton} />
      <PageBody className="grid content-start gap-5">
        <Notices error={error} notice={notice} />
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4 [&>div]:bg-surface">
          <Stat label="Workflows" value={summaries.length} />
          <Stat label="Failing" value={failing} tone={failing > 0 ? "text-bad" : undefined} href={failing > 0 ? "/workflows?status=failed" : undefined} />
          <Stat label="Scheduled" value={scheduled} />
          <Stat label="Runs" value={totalRuns} href="/runs" />
        </dl>
        {summaries.length === 0 ? (
          <EmptyState title="No workflows yet" action={newButton}>
            Start one, pick actions from your apps, and link them on the canvas.
          </EmptyState>
        ) : (
          <WorkflowList
            key={status ?? "all"}
            canEdit={canEdit}
            deleteAction={deleteWorkflows}
            moveAction={moveWorkflows}
            initialStatus={status === "failed" || status === "succeeded" || status === "never" ? status : "all"}
            workflows={summaries.map((workflow) => ({
              id: workflow.id,
              name: workflow.name,
              trigger: workflow.triggerType,
              triggerDetail: workflow.triggerType === "cron" ? workflow.cron ?? "" : "",
              folder: workflow.folder,
              tags: workflow.tags,
              template: workflow.isTemplate,
              stepCount: workflow.stepCount,
              apps: workflow.apps,
              runCount: workflow.runCount,
              lastRun: workflow.lastRun
                ? {
                    id: workflow.lastRun.id,
                    status: workflow.lastRun.status,
                    when: timeAgo(workflow.lastRun.createdAt),
                    at: workflow.lastRun.createdAt.toLocaleString(),
                  }
                : null,
            }))}
          />
        )}
      </PageBody>
    </>
  );
}

function Stat({ label, value, tone, href }: { label: string; value: number; tone?: string; href?: string }) {
  const body = (
    <>
      <dt className="eyebrow">{label}</dt>
      <dd className={`mt-1 font-mono text-xl font-medium ${tone ?? ""}`}>{value}</dd>
    </>
  );
  return href ? (
    <div>
      <Link href={href} className="block px-4 py-3 hover:bg-sunken/60">
        {body}
      </Link>
    </div>
  ) : (
    <div className="px-4 py-3">{body}</div>
  );
}
