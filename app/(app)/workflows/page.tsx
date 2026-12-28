import Link from "next/link";
import { ImportButton } from "@/components/import-button";
import { redirect } from "next/navigation";
import { WorkflowList } from "@/components/workflow-list";
import { EmptyState, Icon, Notices, PageBody, PageHeader, exactTime, timeAgo } from "@/components/ui";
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
  const newButton = canEdit ? (
    <div className="flex flex-wrap items-center gap-2">
      <a href="/api/workflows/export" className="btn">
        Export
      </a>
      <ImportButton action={importWorkflows} />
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
      <PageHeader
        title="Workflows"
        description="Build, run and organise your automations."
        actions={
          <>
            <Link href="/workflows/bundles" className="btn">
              Bundles
            </Link>
            <Link href="/workflows/draft" className="btn">
              Draft with AI
            </Link>
            {newButton}
          </>
        }
      />
      <PageBody className="grid content-start gap-5">
        <Notices error={error} notice={notice} />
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
            initialEmpty={status === "empty"}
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
              activity: workflow.activity,
              lastRun: workflow.lastRun
                ? {
                    id: workflow.lastRun.id,
                    status: workflow.lastRun.status,
                    when: timeAgo(workflow.lastRun.createdAt),
                    at: exactTime(workflow.lastRun.createdAt),
                  }
                : null,
            }))}
          />
        )}
      </PageBody>
    </>
  );
}
