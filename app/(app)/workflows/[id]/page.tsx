import { asc, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { WorkflowEditor } from "@/components/workflow-editor";
import { deleteWorkflow, duplicateWorkflow, enqueueManualRun, publishWorkflow } from "@/lib/actions/workflows";
import { draftChanges, type PublishedEdge, type PublishedStep } from "@/lib/workflows/publish";
import { parseInputs, parseOutputs } from "@/lib/workflows/io";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";
import { credentials, tenantMembers, tenants, variables, workflowVersions, workflows } from "@/lib/db/schema";
import { workerHealth } from "@/lib/runs/health";
import { getScope, workflowVisible as visibleInScope } from "@/lib/auth/scope";
import { workflowVisible } from "@/lib/runs/pools";
import { listOperations, getWorkflow } from "@/lib/workflows/queries";
import type { Condition } from "@/lib/runner/condition";
import { linearEdges } from "@/lib/workflows/graph";
import { formDirectory } from "@/lib/forms/directory";
import { stepKinds, type EdgeOutcome, type FormField, type FormOptions, type StepKind, type TriggerType } from "@/lib/workflows/types";

export default async function WorkflowPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ drafted?: string; notes?: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const found = await getWorkflow(id);
  if (!found) notFound();
  if (!hasRole(user.role, "admin")) {
    const member = await getDb().select().from(tenantMembers).where(eq(tenantMembers.userId, user.id));
    if (!workflowVisible(found.workflow, member.map((row) => row.tenantId), false)) notFound();
  }
  const operations = await listOperations();
  const db = getDb();
  const variableRows = await db.select({ name: variables.name }).from(variables);
  const credentialRows = await db.select({ id: credentials.id, name: credentials.name, authType: credentials.authType, integrationId: credentials.integrationId }).from(credentials);
  const versionRows = await db.select().from(workflowVersions).where(eq(workflowVersions.workflowId, id)).orderBy(desc(workflowVersions.createdAt)).limit(8);
  const tenantRows = await db.select({ id: tenants.id, name: tenants.name }).from(tenants);
  const { workflow, steps, edges, recentRuns } = found;
  const settings = await getSettings();
  const origin = resolvePublicUrl(settings.publicUrl);
  const scope = await getScope(user);
  const workflowRows = (
    await db
      .select({ id: workflows.id, name: workflows.name, triggerType: workflows.triggerType, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId, inputs: workflows.inputs, outputs: workflows.outputs })
      .from(workflows)
      .orderBy(asc(workflows.name))
  )
    .filter((row) => visibleInScope(scope, row))
    .map((row) => ({ id: row.id, name: row.name, triggerType: row.triggerType, inputs: parseInputs(row.inputs), outputs: parseOutputs(row.outputs) }));
  const health = await workerHealth();
  const directory = await formDirectory(user);
  const changes =
    workflow.publishedVersion > 0
      ? draftChanges(
          { steps: (workflow.publishedSteps ?? []) as PublishedStep[], edges: (workflow.publishedEdges ?? []) as PublishedEdge[] },
          { steps: steps as unknown as PublishedStep[], edges: edges as unknown as PublishedEdge[] },
        )
      : null;

  const { drafted, notes } = await searchParams;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {drafted ? (
        <p className="notice notice-warn shrink-0 rounded-none border-x-0 border-t-0 text-xs">
          Drafted with AI and not published. Check each step before running it.{notes ? ` ${notes.slice(0, 600)}` : ""}
        </p>
      ) : null}
      <div className="min-h-0 flex-1">
      <WorkflowEditor
        operations={operations}
        webhookUrl={`${origin}/api/webhooks/${workflow.webhookToken}`}
        runAction={hasRole(user.role, "operator") ? enqueueManualRun.bind(null, workflow.id) : undefined}
        duplicateAction={duplicateWorkflow.bind(null, workflow.id)}
        publish={{
          action: hasRole(user.role, "editor") ? publishWorkflow.bind(null, workflow.id) : undefined,
          version: workflow.publishedVersion,
          publishedAt: workflow.publishedAt?.toLocaleString() ?? null,
          publishedBy: workflow.publishedBy,
          changes,
        }}
        deleteAction={deleteWorkflow.bind(null, workflow.id)}
        readOnly={!hasRole(user.role, "editor")}
        variableNames={variableRows.map((row) => row.name)}
        credentials={credentialRows}
        tenants={tenantRows}
        people={directory.users}
        workflowChoices={workflowRows.filter((row) => row.id !== workflow.id)}
        pools={health.pools}
        notifications={{ email: Boolean(settings.failureNotifyEmail && settings.failureNotifyCredentialId), channel: Boolean(settings.failureChannel && settings.failureChannelUrl) }}
        versions={versionRows.map((version) => {
          const snapshot = version.snapshot as { steps?: { stepKey?: string; kind?: string }[] };
          return {
            id: version.id,
            name: version.name,
            number: version.number,
            createdAt: version.createdAt.toLocaleString(),
            steps: (snapshot.steps ?? []).map((step) => ({ stepKey: step.stepKey ?? "", kind: step.kind ?? "action" })),
          };
        })}
        runs={recentRuns.map((run) => ({
          id: run.id,
          status: run.status,
          createdAt: run.createdAt.toLocaleString(),
        }))}
        workflow={{
          id: workflow.id,
          name: workflow.name,
          triggerType: workflow.triggerType as TriggerType,
          cron: workflow.cron ?? "",
          formFields: (Array.isArray(workflow.formFields) ? workflow.formFields : []) as FormField[],
          formOptions: (workflow.formOptions ?? {}) as FormOptions,
          folder: workflow.folder,
          tags: Array.isArray(workflow.tags) ? (workflow.tags as string[]) : [],
          isTemplate: workflow.isTemplate,
          maxConcurrent: workflow.maxConcurrent,
          webhookResponse: workflow.webhookResponse === "step" ? "step" : "immediate",
          pollIntervalSeconds: workflow.pollIntervalSeconds,
          pollOperationId: workflow.pollOperationId ?? "",
          imapCredentialId: workflow.imapCredentialId ?? "",
          tenantMode: workflow.tenantMode === "one" || workflow.tenantMode === "each" ? workflow.tenantMode : "none",
          tenantId: workflow.tenantId ?? "",
          workerLabel: workflow.workerLabel,
          webhookVerify: workflow.webhookVerify === "header" || workflow.webhookVerify === "hmac" ? workflow.webhookVerify : "path",
          webhookHeader: workflow.webhookHeader,
          errorWorkflowId: workflow.errorWorkflowId ?? "",
          minutesSaved: workflow.minutesSaved,
          retryAttempts: workflow.retryAttempts,
          retryDelaySeconds: workflow.retryDelaySeconds,
          inputs: parseInputs(workflow.inputs),
          outputs: parseOutputs(workflow.outputs),
          steps: steps.map((step) => ({
            stepKey: step.stepKey,
            keyManual: step.keyManual,
            kind: stepKinds.includes(step.kind as StepKind) ? (step.kind as StepKind) : "action",
            operationId: step.operationId ?? "",
            credentialId: step.credentialId ?? "",
            config: JSON.stringify(step.config ?? {}, null, 2),
            inputTemplate: JSON.stringify(step.inputTemplate, null, 2),
            retries: step.retries,
            timeoutMs: step.timeoutMs,
            continueOnError: step.continueOnError,
            paginate: step.paginate,
            pageStyle: step.pageStyle === "page" || step.pageStyle === "offset" || step.pageStyle === "cursor" ? step.pageStyle : "link",
            pageLimit: step.pageLimit,
            pageSize: step.pageSize,
            pageParam: step.pageParam,
            workerLabel: step.workerLabel,
            pinned: step.pinned == null ? "" : JSON.stringify(step.pinned, null, 2),
            x: step.posX ?? undefined,
            y: step.posY ?? undefined,
          })),
          edges:
            edges.length > 0
              ? edges.map((edge) => ({
                  from: edge.fromKey,
                  to: edge.toKey,
                  on: edge.onStatus as EdgeOutcome,
                  port: edge.port,
                  condition: (edge.condition ?? null) as Condition | null,
                }))
              : linearEdges(steps.map((step) => step.stepKey)),
        }}
      />
      </div>
    </div>
  );
}
