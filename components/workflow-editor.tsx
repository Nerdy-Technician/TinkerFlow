"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { restoreWorkflowVersion, saveWorkflow } from "@/lib/actions/workflows";
import { testStep } from "@/lib/actions/test-step";
import { conditionOperators, type ConditionOperator } from "@/lib/runner/condition";
import { sampleExpressions } from "@/lib/workflows/fields";
import { renameInEdges } from "@/lib/workflows/graph";
import { actionKeyBase, keyIsAutomatic, uniqueStepKey } from "@/lib/workflows/step-key";
import { variableSuggestions } from "@/lib/workflows/inputs";
import { stepKinds, type FormAccess, type FormField, type FormOptions, type StepKind } from "@/lib/workflows/types";
import type { EdgeDraft, EdgeOutcome, OperationChoice, StepDraft, TriggerType, WorkflowDraft } from "@/lib/workflows/types";
import { ActionSelect } from "./action-select";
import { FormDesigner, FormFieldInspector, FormSettingsInspector } from "./form-designer";
import { AppMark } from "./app-mark";
import { FlowCanvas, type CanvasSelection } from "./flow-canvas";
import { StepInputs } from "./step-inputs";
import { Icon, MethodBadge, StatusBadge, type IconName } from "./ui";

const emptyTemplate = `{
  "path": {},
  "query": {},
  "body": {}
}`;

const builtinMarks: Record<Exclude<StepKind, "action">, { icon: IconName; tone: string }> = {
  http: { icon: "globe", tone: "var(--mark-http)" },
  code: { icon: "braces", tone: "var(--mark-code)" },
  set: { icon: "sliders", tone: "var(--mark-set)" },
  filter: { icon: "funnel", tone: "var(--mark-filter)" },
  map: { icon: "reshape", tone: "var(--mark-map)" },
  merge: { icon: "fork", tone: "var(--mark-merge)" },
  loop: { icon: "repeat", tone: "var(--mark-loop)" },
  switch: { icon: "branch", tone: "var(--mark-switch)" },
  wait: { icon: "clock", tone: "var(--mark-wait)" },
  stop: { icon: "halt", tone: "var(--mark-stop)" },
  workflow: { icon: "flow", tone: "var(--mark-flow)" },
  email: { icon: "mail", tone: "var(--mark-mail)" },
  ssh: { icon: "terminal", tone: "var(--mark-ssh)" },
  sql: { icon: "database", tone: "var(--mark-sql)" },
  ai: { icon: "spark", tone: "var(--mark-ai)" },
  respond: { icon: "reply", tone: "var(--mark-reply)" },
  approval: { icon: "stamp", tone: "var(--mark-approve)" },
  notify: { icon: "hook", tone: "var(--mark-mail)" },
  store: { icon: "database", tone: "var(--mark-sql)" },
};

function BuiltinMark({ kind, className = "h-6 w-6" }: { kind: Exclude<StepKind, "action">; className?: string }) {
  const mark = builtinMarks[kind];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-md ${className}`} style={{ background: `color-mix(in srgb, ${mark.tone} 18%, transparent)`, color: mark.tone }}>
      <Icon name={mark.icon} className="h-3.5 w-3.5" />
    </span>
  );
}

const builtinLabels: Record<Exclude<StepKind, "action">, string> = {
  http: "HTTP request",
  code: "Code",
  set: "Set fields",
  filter: "Filter",
  map: "Map",
  merge: "Merge",
  loop: "Loop",
  switch: "Switch",
  wait: "Wait",
  stop: "Stop",
  workflow: "Sub-workflow",
  email: "Email",
  ssh: "SSH",
  sql: "Database",
  ai: "AI",
  respond: "Respond",
  approval: "Approval",
  notify: "Notify",
  store: "Store",
};

const builtinConfig: Record<Exclude<StepKind, "action">, string> = {
  http: '{\n  "method": "GET",\n  "url": "https://",\n  "allowPrivateNetwork": false\n}',
  code: '{\n  "language": "javascript",\n  "source": "return input"\n}',
  set: '{\n  "values": {}\n}',
  filter: '{\n  "items": "{{steps.list.json}}",\n  "where": { "left": "{{item.ok}}", "op": "equals", "right": "true" }\n}',
  map: '{\n  "items": "{{steps.list.json}}",\n  "as": { "id": "{{item.id}}" }\n}',
  merge: '{\n  "mode": "concat",\n  "sources": []\n}',
  loop: '{\n  "items": "{{steps.list.json}}"\n}',
  switch: '{\n  "value": "{{trigger.body.status}}",\n  "cases": ["open", "closed"]\n}',
  wait: '{\n  "seconds": 5\n}',
  stop: '{\n  "message": "Stopped"\n}',
  workflow: '{\n  "workflowId": "",\n  "input": {}\n}',
  email: '{\n  "credentialId": "",\n  "to": "",\n  "subject": "",\n  "text": ""\n}',
  ssh: '{\n  "host": "",\n  "port": 22,\n  "username": "",\n  "command": "",\n  "allowPrivateNetwork": true\n}',
  sql: '{\n  "query": "select 1",\n  "params": [],\n  "allowPrivateNetwork": true\n}',
  ai: '{\n  "prompt": ""\n}',
  respond: '{\n  "status": 200,\n  "body": { "ok": true }\n}',
  approval: '{\n  "to": "",\n  "credentialId": ""\n}',
  notify: '{\n  "credentialId": "",\n  "title": "",\n  "text": ""\n}',
  store: '{\n  "op": "set",\n  "key": "seen.ticket",\n  "value": "{{trigger.body.id}}"\n}',
};

const operatorLabels: Record<ConditionOperator, string> = {
  equals: "equals",
  not_equals: "does not equal",
  contains: "contains",
  exists: "has a value",
  not_exists: "is empty",
  gt: "is greater than",
  lt: "is less than",
};

const triggerIcons: Record<TriggerType, IconName> = { manual: "hand", webhook: "hook", cron: "clock", form: "upload", error: "bolt", poll: "history", imap: "hook" };

type RunLink = { id: string; status: string; createdAt: string };

export function WorkflowEditor({
  workflow,
  operations,
  webhookUrl,
  runs = [],
  runAction,
  duplicateAction,
  deleteAction,
  variableNames = [],
  credentials = [],
  versions = [],
  tenants = [],
  people = [],
  readOnly = false,
}: {
  workflow: WorkflowDraft;
  operations: OperationChoice[];
  credentials?: { id: string; name: string; authType?: string; integrationId: string | null }[];
  versions?: { id: string; name: string; createdAt: string; steps: { stepKey: string; kind: string }[] }[];
  tenants?: { id: string; name: string }[];
  people?: { label: string; value: string }[];
  webhookUrl?: string;
  runs?: RunLink[];
  runAction?: (formData: FormData) => void | Promise<void>;
  duplicateAction?: (formData: FormData) => void | Promise<void>;
  deleteAction?: (formData: FormData) => void | Promise<void>;
  variableNames?: string[];
  readOnly?: boolean;
}) {
  const [name, setName] = useState(workflow.name);
  const [steps, setSteps] = useState<StepDraft[]>(() =>
    workflow.steps.map((step, index) => ({ ...step, x: step.x ?? 280 * (index + 1), y: step.y ?? 0 })),
  );
  const [edges, setEdges] = useState<EdgeDraft[]>(workflow.edges);
  const [trigger, setTrigger] = useState<TriggerType>(workflow.triggerType);
  const [cron, setCron] = useState(workflow.cron);
  const [formFields, setFormFields] = useState<FormField[]>(workflow.formFields ?? []);
  const [formTitle, setFormTitle] = useState(workflow.formOptions?.title ?? "");
  const [formIntro, setFormIntro] = useState(workflow.formOptions?.intro ?? "");
  const [formSubmit, setFormSubmit] = useState(workflow.formOptions?.submit ?? "");
  const [formSuccess, setFormSuccess] = useState(workflow.formOptions?.success ?? "");
  const [formAccess, setFormAccess] = useState<FormAccess>(workflow.formOptions?.access === "signed_in" || workflow.formOptions?.access === "tenant" ? workflow.formOptions.access : "public");
  const [formWait, setFormWait] = useState(workflow.formOptions?.wait === true);
  const [design, setDesign] = useState<"canvas" | "form">(workflow.triggerType === "form" ? "form" : "canvas");
  const [formFocus, setFormFocus] = useState<number | "settings">("settings");
  const [folder, setFolder] = useState(workflow.folder ?? "");
  const [tags, setTags] = useState((workflow.tags ?? []).join(", "));
  const [isTemplate, setIsTemplate] = useState(workflow.isTemplate === true);
  const [maxConcurrent, setMaxConcurrent] = useState(String(workflow.maxConcurrent ?? 0));
  const [webhookResponse, setWebhookResponse] = useState(workflow.webhookResponse ?? "immediate");
  const [pollInterval, setPollInterval] = useState(String(workflow.pollIntervalSeconds ?? 300));
  const [pollOperationId, setPollOperationId] = useState(workflow.pollOperationId ?? "");
  const [imapCredentialId, setImapCredentialId] = useState(workflow.imapCredentialId ?? "");
  const [tenantMode, setTenantMode] = useState(workflow.tenantMode ?? "none");
  const [tenantId, setTenantId] = useState(workflow.tenantId ?? "");
  const [workerLabel, setWorkerLabel] = useState(workflow.workerLabel ?? "");
  const [webhookVerify, setWebhookVerify] = useState(workflow.webhookVerify ?? "path");
  const [webhookHeader, setWebhookHeader] = useState(workflow.webhookHeader ?? "");
  const [compareId, setCompareId] = useState<string | null>(null);
  const [sampleBody, setSampleBody] = useState("{\n}");
  const [testOutput, setTestOutput] = useState("");
  const [selection, setSelection] = useState<CanvasSelection>({ kind: "trigger" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function addOperation(operation: OperationChoice) {
    const base = actionKeyBase(operation);
    let key = base;
    let suffix = 2;
    while (steps.some((step) => step.stepKey === key)) {
      key = `${base}${suffix}`;
      suffix += 1;
    }
    const anchor = selection.kind === "step" ? steps[selection.index] : undefined;
    const from = anchor?.stepKey ?? (selection.kind === "trigger" ? "trigger" : null);
    const furthest = Math.max(0, ...steps.map((step) => step.x ?? 0));
    const x = anchor ? (anchor.x ?? 0) + 280 : furthest + 280;
    const y = anchor?.y ?? 0;
    setSteps([...steps, { stepKey: key, kind: "action", operationId: operation.id, credentialId: "", config: "{}", inputTemplate: emptyTemplate, retries: 0, timeoutMs: 30000, x, y }]);
    if (from) setEdges([...edges, { from, to: key, on: from === "trigger" ? "always" : "success", port: portFor(steps.find((step) => step.stepKey === from)) }]);
    setSelection({ kind: "step", index: steps.length });
  }

  function addBuiltin(kind: Exclude<StepKind, "action">) {
    const base = kind;
    let key: string = base;
    let suffix = 2;
    while (steps.some((step) => step.stepKey === key)) {
      key = `${base}${suffix}`;
      suffix += 1;
    }
    const furthest = Math.max(0, ...steps.map((step) => step.x ?? 0));
    setSteps([...steps, { stepKey: key, kind, operationId: "", credentialId: "", config: builtinConfig[kind], inputTemplate: "{}", retries: 0, timeoutMs: 30000, x: furthest + 280, y: 0 }]);
    setSelection({ kind: "step", index: steps.length });
  }

  function changeOperation(index: number, operationId: string) {
    const step = steps[index];
    const previous = operations.find((operation) => operation.id === step?.operationId);
    const next = operations.find((operation) => operation.id === operationId);
    const patch: Partial<StepDraft> = { operationId };
    const generated =
      Boolean(step) &&
      !step?.keyManual &&
      operations.some((operation) => keyIsAutomatic(step?.stepKey ?? "", actionKeyBase(operation)) || keyIsAutomatic(step?.stepKey ?? "", operation.operationId));
    if (step && next && (generated || (previous && (keyIsAutomatic(step.stepKey, actionKeyBase(previous)) || keyIsAutomatic(step.stepKey, previous.operationId))))) {
      const key = uniqueStepKey(actionKeyBase(next), steps.filter((_, other) => other !== index).map((item) => item.stepKey));
      patch.stepKey = key;
      if (key !== step.stepKey) setEdges((current) => renameInEdges(current, step.stepKey, key));
    }
    updateStep(index, patch);
  }

  function updateStep(index: number, patch: Partial<StepDraft>) {
    setSteps((current) => current.map((step, stepIndex) => (stepIndex === index ? { ...step, ...patch } : step)));
  }

  function renameStep(index: number, next: string) {
    const previous = steps[index]?.stepKey;
    updateStep(index, { stepKey: next, keyManual: true });
    if (previous && previous !== next && !steps.some((step, other) => other !== index && step.stepKey === previous)) {
      setEdges((current) => renameInEdges(current, previous, next));
    }
  }

  function removeStep(index: number) {
    const key = steps[index]?.stepKey;
    setSteps((current) => current.filter((_, other) => other !== index));
    setEdges((current) => current.filter((edge) => edge.from !== key && edge.to !== key));
    setSelection({ kind: "trigger" });
  }

  function connect(from: string, to: string) {
    if (from === to) return;
    const on: EdgeOutcome = from === "trigger" ? "always" : "success";
    const port = portFor(steps.find((step) => step.stepKey === from));
    if (edges.some((edge) => edge.from === from && edge.to === to && edge.on === on && (edge.port ?? "") === port)) return;
    setEdges([...edges, { from, to, on, port }]);
    setSelection({ kind: "edge", index: edges.length });
  }

  function updateEdge(index: number, patch: Partial<EdgeDraft>) {
    setEdges((current) => current.map((edge, other) => (other === index ? { ...edge, ...patch } : edge)));
  }

  const selectedStep = selection.kind === "step" ? steps[selection.index] : undefined;
  const selectedOperation = operations.find((operation) => operation.id === selectedStep?.operationId);
  const selectedEdge = selection.kind === "edge" ? edges[selection.index] : undefined;
  const upstream = (key: string) => {
    const seen = new Set<string>();
    const walk = (target: string) => {
      for (const edge of edges) {
        if (edge.to === target && edge.from !== "trigger" && !seen.has(edge.from)) {
          seen.add(edge.from);
          walk(edge.from);
        }
      }
    };
    walk(key);
    return [...seen];
  };

  return (
    <form
      className="flex h-full min-h-0 flex-col"
      action={async () => {
        setSaving(true);
        const result = await saveWorkflow({
          id: workflow.id,
          name,
          triggerType: trigger,
          cron,
          formFields,
          formOptions: { title: formTitle, intro: formIntro, submit: formSubmit, success: formSuccess, access: formAccess, wait: formWait },
          folder,
          tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
          isTemplate,
          maxConcurrent: Number(maxConcurrent) || 0,
          webhookResponse,
          pollIntervalSeconds: Number(pollInterval) || 300,
          pollOperationId,
          imapCredentialId,
          tenantMode,
          tenantId,
          workerLabel,
          webhookVerify,
          webhookHeader,
          steps,
          edges,
        });
        setSaving(false);
        setError(result?.error ?? null);
      }}
    >
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
        <Link href="/workflows" className="btn btn-ghost btn-sm !px-1.5" title="Back to workflows">
          <Icon name="back" className="h-4 w-4" />
          <span className="sr-only">Workflows</span>
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="hidden text-[13px] text-muted sm:inline">Workflows /</span>
          <input
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Untitled workflow"
            aria-label="Workflow name"
            className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[15px] font-semibold outline-none hover:border-line focus:border-ember focus:ring-2 focus:ring-ember/20"
          />
        </div>
        <div className="flex items-center gap-2">
          {error ? <span className="notice notice-bad max-w-72 truncate !py-1 text-xs" title={error}>{error}</span> : null}
          {trigger === "form" ? (
            <div className="segmented" role="group" aria-label="Designer">
              <button type="button" data-active={design === "form"} onClick={() => setDesign("form")}>
                Form
              </button>
              <button type="button" data-active={design === "canvas"} onClick={() => setDesign("canvas")}>
                Workflow
              </button>
            </div>
          ) : null}
          <span className="hidden font-mono text-[11px] text-muted md:inline">
            {steps.length} {steps.length === 1 ? "step" : "steps"} · {edges.length} {edges.length === 1 ? "link" : "links"}
          </span>
          {readOnly ? <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted uppercase">read only</span> : null}
          {deleteAction && !readOnly ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete ${name || "this workflow"} and its run history?`)) deleteAction(new FormData());
              }}
              className="btn btn-ghost btn-sm hover:!text-bad"
              title="Delete workflow"
            >
              <Icon name="trash" className="h-3.5 w-3.5" />
              Delete
            </button>
          ) : null}
          {duplicateAction && !readOnly ? (
            <button type="button" className="btn btn-sm" title="Duplicate workflow" onClick={() => duplicateAction(new FormData())}>
              <Icon name="copy" className="h-3.5 w-3.5" />
              <span className="sr-only">Duplicate</span>
            </button>
          ) : null}
          {workflow.id ? (
            <Link href={`/workflows/${workflow.id}/runs`} className="btn btn-sm">
              <Icon name="history" className="h-3.5 w-3.5" />
              Runs
            </Link>
          ) : null}
          {readOnly ? null : (
            <button type="submit" className="btn btn-sm" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          )}
          {runAction ? (
            <button formAction={runAction} className="btn btn-primary btn-sm">
              <Icon name="play" className="h-3 w-3" />
              Execute
            </button>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {trigger === "form" && design === "form" ? null : <AppsPanel operations={operations} onPick={addOperation} onBuiltin={readOnly ? undefined : addBuiltin} anchor={selection.kind === "step" ? selectedStep?.stepKey : selection.kind === "trigger" ? "trigger" : undefined} />}
        <div className="relative min-h-80 min-w-0 flex-1">
          {trigger === "form" && design === "form" ? (
            <FormDesigner
              name={name}
              title={formTitle}
              onTitle={setFormTitle}
              intro={formIntro}
              submitLabel={formSubmit}
              fields={formFields}
              people={people}
              tenants={tenants.map((tenant) => ({ label: tenant.name, value: tenant.id }))}
              stepCount={steps.length}
              focus={formFocus}
              onFocus={setFormFocus}
              onChange={setFormFields}
            />
          ) : (
          <>
          <FlowCanvas
            trigger={{ title: triggerLabel(trigger), detail: trigger === "cron" ? cron || "Add a schedule" : "Starts this workflow", icon: triggerIcons[trigger] }}
            steps={steps.map((step) => {
              const operation = operations.find((item) => item.id === step.operationId);
              return {
                key: step.stepKey,
                kicker: step.kind === "action" ? operation?.method ?? "—" : builtinLabels[step.kind],
                title: step.stepKey || "unnamed",
                detail: step.kind === "action" ? (operation ? `${operation.integrationName} ${operation.path}` : "Choose an action") : "",
                iconSrc: operation?.iconSrc,
                mark: step.kind === "action" ? undefined : builtinMarks[step.kind].icon,
                markTone: step.kind === "action" ? undefined : builtinMarks[step.kind].tone,
                x: step.x ?? 0,
                y: step.y ?? 0,
              };
            })}
            edges={edges}
            selection={selection}
            onSelect={setSelection}
            onMove={(index, x, y) => updateStep(index, { x, y })}
            onConnect={connect}
          />
          {steps.length === 0 ? (
            <p className="pointer-events-none absolute inset-x-0 bottom-6 mx-auto w-fit rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-muted shadow-sm">
              Pick an action from the apps panel. Drag from a dot to link steps.
            </p>
          ) : null}
          <Legend />
          </>
          )}
        </div>

        <aside className="max-h-[50vh] w-full shrink-0 overflow-auto border-t border-line bg-surface lg:max-h-none lg:w-[22rem] lg:border-t-0 lg:border-l">
          {trigger === "form" && design === "form" && typeof formFocus === "number" && formFields[formFocus] ? (
            <FormFieldInspector
              field={formFields[formFocus]}
              fields={formFields}
              operations={operations}
              onChange={(patch) => setFormFields(formFields.map((item, index) => (index === formFocus ? { ...item, ...patch } : item)))}
              onRemove={() => {
                setFormFields(formFields.filter((_, index) => index !== formFocus));
                setFormFocus("settings");
              }}
              onDuplicate={() => {
                const source = formFields[formFocus];
                if (!source) return;
                const copy = { ...source, key: `${source.key}Copy` };
                const next = [...formFields];
                next.splice(formFocus + 1, 0, copy);
                setFormFields(next);
                setFormFocus(formFocus + 1);
              }}
            />
          ) : trigger === "form" && design === "form" ? (
            <FormSettingsInspector
              title={formTitle}
              intro={formIntro}
              submitLabel={formSubmit}
              success={formSuccess}
              access={formAccess}
              wait={formWait}
              publishedUrl={webhookUrl ? webhookUrl.replace("/api/webhooks/", "/f/") : undefined}
              stepCount={steps.length}
              tenantName={tenants.find((tenant) => tenant.id === tenantId)?.name}
              onChange={(patch: Partial<FormOptions>) => {
                if (patch.title !== undefined) setFormTitle(patch.title);
                if (patch.intro !== undefined) setFormIntro(patch.intro);
                if (patch.submit !== undefined) setFormSubmit(patch.submit);
                if (patch.success !== undefined) setFormSuccess(patch.success);
                if (patch.access !== undefined) setFormAccess(patch.access);
                if (patch.wait !== undefined) setFormWait(patch.wait);
              }}
            />
          ) : selection.kind === "trigger" ? (
            <Inspector kicker="Trigger" title={triggerLabel(trigger)} icon={triggerIcons[trigger]}>
              <div className="grid gap-1.5">
                <span className="label">How this workflow starts</span>
                <select id="workflow-trigger" aria-label="Trigger" className="field" value={trigger} onChange={(event) => {
                  const next = event.target.value as TriggerType;
                  setTrigger(next);
                  if (next === "form") setDesign("form");
                }}>
                  <option value="manual">Manual</option>
                  <option value="webhook">Webhook</option>
                  <option value="cron">Schedule</option>
                  <option value="form">Form</option>
                  <option value="error">When a workflow fails</option>
                  <option value="poll">App event (poll)</option>
                  <option value="imap">Email (IMAP)</option>
                </select>
              </div>
              {trigger === "cron" ? (
                <div className="grid gap-1.5">
                  <label htmlFor="workflow-cron" className="label">
                    Cron expression
                  </label>
                  <input id="workflow-cron" className="field font-mono" value={cron} onChange={(event) => setCron(event.target.value)} placeholder="*/15 * * * *" />
                  <p className="hint">Five fields, evaluated in UTC.</p>
                </div>
              ) : null}
              {trigger === "webhook" && webhookUrl ? (
                <div className="grid gap-1.5">
                  <span className="label">Webhook URL</span>
                  <CopyUrl url={webhookUrl} />
                  <label htmlFor="webhook-response" className="label">
                    Response
                  </label>
                  <select id="webhook-response" className="field" value={webhookResponse} onChange={(event) => setWebhookResponse(event.target.value as "immediate" | "step")}>
                    <option value="immediate">Queue and answer 202</option>
                    <option value="step">Wait for a Respond step</option>
                  </select>
                  <p className="hint">POST JSON here. The body is available as {"{{trigger.body}}"}. A Respond step sets the status and body the caller gets back.</p>
                  <label htmlFor="webhook-verify" className="label">
                    Verification
                  </label>
                  <select id="webhook-verify" className="field" value={webhookVerify} onChange={(event) => setWebhookVerify(event.target.value as "path" | "header" | "hmac")}>
                    <option value="path">Token in the URL is enough</option>
                    <option value="header">Also require the token in a header</option>
                    <option value="hmac">HMAC signature of the raw body</option>
                  </select>
                  {webhookVerify !== "path" ? (
                    <input className="field font-mono" aria-label="Webhook header" placeholder={webhookVerify === "hmac" ? "X-Hub-Signature-256" : "X-TinkerFlow-Token"} value={webhookHeader} onChange={(event) => setWebhookHeader(event.target.value)} />
                  ) : null}
                  <p className="hint">
                    {webhookVerify === "header"
                      ? "Send the URL token in that header as well. The default header is X-TinkerFlow-Token."
                      : webhookVerify === "hmac"
                        ? "Sign the raw body with HMAC-SHA256 using the URL token as the key. Send sha256=<hex> in X-Hub-Signature-256, the same way GitHub does."
                        : "Anyone with the URL can start a run. Use a header or HMAC when the sender can sign the request."}
                  </p>
                </div>
              ) : null}
              {trigger === "webhook" && !webhookUrl ? <p className="hint">Save the workflow to get a webhook URL.</p> : null}
              {trigger === "error" ? <p className="hint">This workflow runs when any other workflow fails. The payload is {"{{trigger.body}}"} with workflowId, workflowName, runId, and error. A failure here does not start another error workflow.</p> : null}
              {trigger === "poll" ? (
                <div className="grid gap-1.5">
                  <label htmlFor="poll-every" className="label">
                    Check every
                  </label>
                  <input id="poll-every" type="number" min={60} className="field font-mono" value={pollInterval} onChange={(event) => setPollInterval(event.target.value)} />
                  <p className="hint">Seconds. The worker calls the action below and starts a run only when the response changes.</p>
                  <span className="label">Action to watch</span>
                  <ActionSelect operations={operations} value={pollOperationId} onChange={setPollOperationId} />
                </div>
              ) : null}
              {trigger === "imap" ? (
                <div className="grid gap-1.5">
                  <label htmlFor="imap-credential" className="label">
                    Mailbox credential
                  </label>
                  <select id="imap-credential" className="field" value={imapCredentialId} onChange={(event) => setImapCredentialId(event.target.value)}>
                    <option value="">Choose an IMAP credential</option>
                    {credentials.filter((credential) => !credential.authType || credential.authType === "imap").map((credential) => (
                      <option key={credential.id} value={credential.id}>
                        {credential.name}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="imap-every" className="label">
                    Check every
                  </label>
                  <input id="imap-every" type="number" min={60} className="field font-mono" value={pollInterval} onChange={(event) => setPollInterval(event.target.value)} />
                  <p className="hint">Unseen messages start a run and are marked seen. Add an IMAP credential on any app page.</p>
                </div>
              ) : null}
              {trigger === "form" && design === "canvas" ? (
                <button type="button" className="btn btn-sm" onClick={() => setDesign("form")}>
                  Open the form designer
                </button>
              ) : null}
              {trigger === "form" ? (webhookUrl ? <p className="hint">Published at {webhookUrl.replace("/api/webhooks/", "/f/")}.</p> : <p className="hint">Save the workflow to publish the form.</p>) : null}
              <div className="grid gap-1.5 border-t border-line pt-3">
                <label htmlFor="workflow-folder" className="label">
                  Folder
                </label>
                <input id="workflow-folder" className="field" value={folder} onChange={(event) => setFolder(event.target.value)} placeholder="Customers / Acme" />
                <label htmlFor="workflow-tags" className="label">
                  Tags
                </label>
                <input id="workflow-tags" className="field" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="rmm, onboarding" />
                <label htmlFor="workflow-concurrency" className="label">
                  Runs at once
                </label>
                <input id="workflow-concurrency" type="number" min={0} className="field font-mono" value={maxConcurrent} onChange={(event) => setMaxConcurrent(event.target.value)} />
                <p className="hint">0 means no limit. Extra runs stay queued.</p>
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={isTemplate} onChange={(event) => setIsTemplate(event.target.checked)} />
                  Template
                </label>
                <p className="hint">Templates stay in the list. Duplicate one to start a real workflow. Export writes the same JSON you can keep in git.</p>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="tenant-mode" className="label">
                  Tenant
                </label>
                <select id="tenant-mode" className="field" value={tenantMode} onChange={(event) => setTenantMode(event.target.value as "none" | "one" | "each")}>
                  <option value="none">Not tenant specific</option>
                  <option value="one">One tenant</option>
                  <option value="each">Each tenant</option>
                </select>
                {tenantMode === "one" ? (
                  <select aria-label="Chosen tenant" className="field" value={tenantId} onChange={(event) => setTenantId(event.target.value)}>
                    <option value="">Choose a tenant</option>
                    {tenants.map((tenant) => (
                      <option key={tenant.id} value={tenant.id}>
                        {tenant.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                <p className="hint">Each tenant starts its own run, with that tenant’s variables and the credential saved for it. The trigger body includes tenant.</p>
                <label htmlFor="worker-pool" className="label">
                  Worker pool
                </label>
                <input id="worker-pool" className="field font-mono" value={workerLabel} onChange={(event) => setWorkerLabel(event.target.value)} placeholder="acme" />
                <p className="hint">Blank runs on the worker with no WORKER_LABELS. A named pool runs only on a worker that lists it. A step can name another pool, and that worker has to have it too, because a run stays on one worker.</p>
              </div>
              {versions.length > 0 ? (
                <div className="grid gap-1">
                  <span className="label">Versions</span>
                  {versions.slice(0, 8).map((version) => {
                    const currentKeys = new Set(steps.map((step) => step.stepKey));
                    const previousKeys = new Set(version.steps.map((step) => step.stepKey));
                    const added = [...currentKeys].filter((key) => !previousKeys.has(key));
                    const removed = [...previousKeys].filter((key) => !currentKeys.has(key));
                    return (
                      <div key={version.id} className="grid gap-1">
                        <div className="flex items-center gap-1">
                          <button type="button" className="btn btn-ghost btn-sm min-w-0 flex-1 justify-between" onClick={() => setCompareId(compareId === version.id ? null : version.id)}>
                            <span className="truncate">{version.name}</span>
                            <span className="text-muted">{version.createdAt}</span>
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => restoreWorkflowVersion(version.id)}>
                            Restore
                          </button>
                        </div>
                        {compareId === version.id ? (
                          <p className="hint">
                            {added.length === 0 && removed.length === 0
                              ? "Same step keys as this version."
                              : `${removed.length ? `Only in this version: ${removed.join(", ")}. ` : ""}${added.length ? `Only in the editor: ${added.join(", ")}.` : ""}`}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              <p className="hint">With the trigger selected, picking an action links it as a starting step.</p>
              <RunList runs={runs} workflowId={workflow.id} />
            </Inspector>
          ) : null}

          {selection.kind === "step" && selectedStep ? (
            <Inspector
              kicker="Step"
              title={<span className="font-mono">{selectedStep.stepKey || "unnamed"}</span>}
              lead={selectedStep.kind === "action" ? (selectedOperation ? <AppMark src={selectedOperation.iconSrc} name={selectedOperation.integrationName} className="h-7 w-7" /> : undefined) : <BuiltinMark kind={selectedStep.kind} className="h-7 w-7" />}
              action={
                <button type="button" className="btn btn-ghost btn-sm hover:!text-bad" onClick={() => removeStep(selection.index)}>
                  Remove
                </button>
              }
            >
              <div className="grid gap-1.5">
                <label htmlFor="step-key" className="label">
                  Step key
                </label>
                <input id="step-key" className="field font-mono" value={selectedStep.stepKey} onChange={(event) => renameStep(selection.index, event.target.value)} />
                <label htmlFor="step-pool" className="label">
                  Worker pool
                </label>
                <input id="step-pool" className="field font-mono" value={selectedStep.workerLabel ?? ""} placeholder="Workflow pool" onChange={(event) => updateStep(selection.index, { workerLabel: event.target.value })} />
                <p className="hint">
                  Later steps read this one as <code className="font-mono text-ink">{`{{steps.${selectedStep.stepKey || "key"}.json}}`}</code>. Inside a loop, the current entry is <code className="font-mono text-ink">{"{{item}}"}</code>.
                </p>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="step-credential" className="label">
                  Credential
                </label>
                <select id="step-credential" className="field" value={selectedStep.credentialId} onChange={(event) => updateStep(selection.index, { credentialId: event.target.value })}>
                  <option value="">App default</option>
                  {credentials.map((credential) => (
                    <option key={credential.id} value={credential.id}>
                      {credential.name}
                    </option>
                  ))}
                </select>
              </div>
              {selectedStep.kind === "action" ? (
              <div className="grid gap-1.5">
                <label htmlFor="step-operation" className="label">
                  Action
                </label>
                <ActionSelect
                  operations={operations}
                  value={selectedStep.operationId}
                  integrationId={selectedOperation?.integrationId}
                  onIntegration={(integrationId) => {
                    if (selectedOperation && selectedOperation.integrationId !== integrationId) updateStep(selection.index, { operationId: "" });
                  }}
                  onChange={(operationId) => changeOperation(selection.index, operationId)}
                />
                {selectedOperation ? (
                  <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                    <MethodBadge method={selectedOperation.method} />
                    <span className="truncate font-mono">{selectedOperation.path}</span>
                  </p>
                ) : null}
                {selectedOperation?.description || selectedOperation?.summary ? <p className="hint">{selectedOperation.description || selectedOperation.summary}</p> : null}
              </div>
              ) : selectedStep.kind === "email" || selectedStep.kind === "notify" ? (
              <RelayFields
                kind={selectedStep.kind}
                config={selectedStep.config}
                credentials={credentials}
                onChange={(config) => updateStep(selection.index, { config })}
              />
              ) : (
              <div className="grid gap-1.5">
                <label htmlFor="step-config" className="label">
                  {builtinLabels[selectedStep.kind]} settings
                </label>
                <textarea id="step-config" className="field min-h-40 font-mono text-xs" value={selectedStep.config} onChange={(event) => updateStep(selection.index, { config: event.target.value })} />
                <p className="hint">Loop outputs are each and done. Switch outputs are the case names, plus default. Code returns a value. JavaScript can say return input. Python assigns result.</p>
              </div>
              )}
              {selectedStep.kind === "action" ? (
              <div className="border-t border-line pt-4">
                <StepInputs
                  key={`${selection.index}-${selectedStep.operationId}`}
                  operation={selectedOperation}
                  template={selectedStep.inputTemplate}
                  priorKeys={upstream(selectedStep.stepKey)}
                  variableNames={variableNames}
                  samples={sampleExpressions(pinnedSamples(steps, upstream(selectedStep.stepKey)))}
                  onChange={(inputTemplate) => updateStep(selection.index, { inputTemplate })}
                />
              </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                <div className="grid gap-1">
                  <label htmlFor="step-retries" className="label">
                    Retries
                  </label>
                  <input id="step-retries" type="number" min={0} max={5} className="field font-mono" value={selectedStep.retries ?? 0} onChange={(event) => updateStep(selection.index, { retries: Number(event.target.value) })} />
                </div>
                <div className="grid gap-1">
                  <label htmlFor="step-timeout" className="label">
                    Timeout, seconds
                  </label>
                  <input id="step-timeout" type="number" min={1} max={120} className="field font-mono" value={Math.round((selectedStep.timeoutMs ?? 30000) / 1000)} onChange={(event) => updateStep(selection.index, { timeoutMs: Number(event.target.value) * 1000 })} />
                </div>
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={selectedStep.continueOnError === true} onChange={(event) => updateStep(selection.index, { continueOnError: event.target.checked })} />
                  Continue on error
                </label>
                {selectedStep.kind === "action" ? (
                  <label className="flex items-center gap-2 text-[13px]">
                    <input type="checkbox" checked={selectedStep.paginate === true} onChange={(event) => updateStep(selection.index, { paginate: event.target.checked })} />
                    Follow pages
                  </label>
                ) : null}
              </div>
              {selectedStep.kind === "action" && selectedStep.paginate ? (
                <div className="grid grid-cols-2 gap-2">
                  <select aria-label="Page style" className="field" value={selectedStep.pageStyle ?? "link"} onChange={(event) => updateStep(selection.index, { pageStyle: event.target.value as StepDraft["pageStyle"] })}>
                    <option value="link">Link header or next field</option>
                    <option value="page">page and pageSize</option>
                    <option value="offset">offset and limit</option>
                    <option value="cursor">cursor</option>
                  </select>
                  <input aria-label="Page limit" type="number" min={1} max={100} className="field font-mono" value={selectedStep.pageLimit ?? 10} onChange={(event) => updateStep(selection.index, { pageLimit: Number(event.target.value) })} />
                  <input aria-label="Page size" type="number" min={1} max={1000} className="field font-mono" placeholder="Page size" value={selectedStep.pageSize ?? 100} onChange={(event) => updateStep(selection.index, { pageSize: Number(event.target.value) })} />
                  <input aria-label="Page parameter" className="field font-mono" placeholder="Parameter name" value={selectedStep.pageParam ?? ""} onChange={(event) => updateStep(selection.index, { pageParam: event.target.value })} />
                  <p className="hint col-span-2">Stops after this many pages, or when a page comes back shorter than the page size. Leave the parameter blank to use page, offset, or cursor.</p>
                </div>
              ) : null}
              <div className="grid gap-1.5">
                <label htmlFor="step-pin" className="label">
                  Pinned sample
                </label>
                <textarea id="step-pin" className="field min-h-16 font-mono text-xs" placeholder="Leave empty to call the real action" value={selectedStep.pinned ?? ""} onChange={(event) => updateStep(selection.index, { pinned: event.target.value })} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      const pins: Record<string, unknown> = {};
                      for (const step of steps) {
                        if (!step.pinned?.trim() || step.stepKey === selectedStep.stepKey) continue;
                        try {
                          pins[step.stepKey] = JSON.parse(step.pinned);
                        } catch {
                          setTestOutput("Another step's pinned sample is not JSON.");
                          return;
                        }
                      }
                      const result = await testStep({ step: { ...selectedStep, pinned: "" }, triggerBody: sampleBody, pins });
                      setTestOutput(result.error ?? JSON.stringify(result.output, null, 2));
                    }}
                  >
                    Test this step
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => testOutput && updateStep(selection.index, { pinned: testOutput })}>
                    Pin last result
                  </button>
                </div>
                <textarea aria-label="Sample trigger" className="field min-h-16 font-mono text-xs" value={sampleBody} onChange={(event) => setSampleBody(event.target.value)} />
                {testOutput ? <pre className="max-h-40 overflow-auto rounded-md border border-line p-2 font-mono text-[11px] whitespace-pre-wrap">{testOutput}</pre> : null}
              </div>
              <p className="hint">With this step selected, picking an action links it as the next step. From a loop, the first link is the each branch. An approval step pauses until someone opens its link. Name the link port approved or rejected when you want both outcomes.</p>
            </Inspector>
          ) : null}

          {selection.kind === "edge" && selectedEdge ? (
            <EdgeInspector
              edge={selectedEdge}
              variables={variableSuggestions(selectedEdge.from === "trigger" ? [] : [selectedEdge.from, ...upstream(selectedEdge.from)], variableNames)}
              onChange={(patch) => updateEdge(selection.index, patch)}
              onRemove={() => {
                setEdges((current) => current.filter((_, other) => other !== selection.index));
                setSelection({ kind: "trigger" });
              }}
            />
          ) : null}
        </aside>
      </div>
    </form>
  );
}

function Inspector({
  kicker,
  title,
  icon,
  lead,
  action,
  children,
}: {
  kicker: string;
  title: React.ReactNode;
  icon?: IconName;
  lead?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {lead ??
            (icon ? (
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-ember/10 text-ember">
                <Icon name={icon} className="h-4 w-4" />
              </span>
            ) : null)}
          <div className="min-w-0">
            <p className="eyebrow">{kicker}</p>
            <h2 className="truncate text-sm font-semibold">{title}</h2>
          </div>
        </div>
        {action}
      </div>
      <div className="grid gap-4 p-4">{children}</div>
    </div>
  );
}

function EdgeInspector({
  edge,
  variables,
  onChange,
  onRemove,
}: {
  edge: EdgeDraft;
  variables: string[];
  onChange: (patch: Partial<EdgeDraft>) => void;
  onRemove: () => void;
}) {
  const condition = edge.condition ?? { left: "", op: "equals" as ConditionOperator, right: "" };
  const needsRight = !["exists", "not_exists"].includes(condition.op);
  const outcomes: { value: EdgeOutcome; label: string; tone: string }[] = [
    { value: "success", label: "Succeeds", tone: "bg-ok" },
    { value: "failure", label: "Fails", tone: "bg-bad" },
    { value: "always", label: "Either way", tone: "bg-muted" },
  ];
  return (
    <Inspector
      kicker="Link"
      title={
        <span className="font-mono">
          {edge.from} <span className="text-muted">→</span> {edge.to}
        </span>
      }
      icon="flow"
      action={
        <button type="button" className="btn btn-ghost btn-sm hover:!text-bad" onClick={onRemove}>
          Remove
        </button>
      }
    >
      <div className="grid gap-1.5">
        <label htmlFor="edge-port" className="label">
          Output
        </label>
        <input id="edge-port" className="field font-mono" value={edge.port ?? ""} placeholder="each, done, or a switch case" onChange={(event) => onChange({ port: event.target.value })} />
        <p className="hint">Leave this empty for a normal link. Loop uses each and done. Switch uses a case name or default.</p>
      </div>
      {edge.from === "trigger" ? (
        <p className="hint">Links from the trigger always run when the workflow starts, unless a condition below says otherwise.</p>
      ) : (
        <div className="grid gap-1.5">
          <span className="label">Follow this link when {edge.from}</span>
          <div className="segmented w-full" role="radiogroup" aria-label="Outcome">
            {outcomes.map((item) => (
              <button key={item.value} type="button" role="radio" aria-checked={edge.on === item.value} data-active={edge.on === item.value} onClick={() => onChange({ on: item.value })} className="flex-1 justify-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${item.tone}`} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <fieldset className="grid gap-2.5 rounded-md border border-line p-3">
        <legend className="eyebrow px-1">Only if</legend>
        <div className="grid gap-1.5">
          <label htmlFor="edge-left" className="label">
            Value
          </label>
          <input
            id="edge-left"
            className="field font-mono text-xs"
            placeholder="{{steps.key.json.field}}"
            value={condition.left}
            onChange={(event) => onChange({ condition: { ...condition, left: event.target.value } })}
          />
          {variables.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {variables.map((variable) => (
                <button key={variable} type="button" onClick={() => onChange({ condition: { ...condition, left: variable } })} className="token">
                  {variable}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="edge-op" className="label">
            Comparison
          </label>
          <select
            id="edge-op"
            className="field"
            value={condition.op}
            onChange={(event) => onChange({ condition: { ...condition, op: event.target.value as ConditionOperator } })}
          >
            {conditionOperators.map((operator) => (
              <option key={operator} value={operator}>
                {operatorLabels[operator]}
              </option>
            ))}
          </select>
        </div>
        {needsRight ? (
          <div className="grid gap-1.5">
            <label htmlFor="edge-right" className="label">
              Compared with
            </label>
            <input
              id="edge-right"
              className="field"
              value={condition.right ?? ""}
              onChange={(event) => onChange({ condition: { ...condition, right: event.target.value } })}
            />
          </div>
        ) : null}
        {condition.left.trim() ? (
          <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={() => onChange({ condition: null })}>
            Clear condition
          </button>
        ) : (
          <p className="hint">Leave the value empty to always follow this link.</p>
        )}
      </fieldset>
    </Inspector>
  );
}

function AppsPanel({ operations, onPick, onBuiltin, anchor }: { operations: OperationChoice[]; onPick: (operation: OperationChoice) => void; onBuiltin?: (kind: Exclude<StepKind, "action">) => void; anchor?: string }) {
  const [query, setQuery] = useState("");
  const [openApp, setOpenApp] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const groups = new Map<string, OperationChoice[]>();
  for (const operation of operations) {
    if (operation.hidden) continue;
    const list = groups.get(operation.integrationId) ?? [];
    list.push(operation);
    groups.set(operation.integrationId, list);
  }
  const apps = [...groups.entries()].filter(([, actions]) => {
    if (!needle) return true;
    if (actions[0]?.integrationName.toLowerCase().includes(needle)) return true;
    return actions.some((action) => matchesAction(action, needle));
  });

  return (
    <aside className="flex max-h-56 w-full shrink-0 flex-col border-b border-line bg-surface lg:max-h-none lg:w-64 lg:border-r lg:border-b-0">
      <div className="grid gap-2 border-b border-line p-3">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Actions</p>
          <Link href="/integrations/new" className="text-[11px] text-muted hover:text-ember">
            + Upload spec
          </Link>
        </div>
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-2 left-2.5 h-4 w-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps and actions" aria-label="Search apps and actions" className="field pl-8" />
        </div>
        {onBuiltin ? (
          <div className="grid grid-cols-2 gap-1">
            {stepKinds.filter((kind): kind is Exclude<StepKind, "action"> => kind !== "action" && (!needle || builtinLabels[kind].toLowerCase().includes(needle))).map((kind) => (
              <button key={kind} type="button" className="flex min-w-0 items-center gap-1.5 rounded-md px-1 py-1 text-left hover:bg-sunken" onClick={() => onBuiltin(kind)}>
                <BuiltinMark kind={kind} />
                <span className="truncate text-[11px]">{builtinLabels[kind]}</span>
              </button>
            ))}
          </div>
        ) : null}
        <p className="text-[11px] text-muted">
          {anchor ? (
            <>
              Adds after <span className="font-mono text-ink">{anchor}</span>
            </>
          ) : (
            "Adds an unlinked step"
          )}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-1.5">
        {apps.length === 0 ? <p className="px-2 py-3 text-xs text-muted">{operations.length === 0 ? "Upload a spec to get actions." : "No actions match."}</p> : null}
        {apps.map(([appId, actions]) => {
          const name = actions[0]?.integrationName ?? "App";
          const visible = needle ? actions.filter((action) => name.toLowerCase().includes(needle) || matchesAction(action, needle)) : actions;
          const expanded = openApp === appId || needle.length > 0;
          return (
            <div key={appId} className="mb-0.5">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpenApp(openApp === appId ? null : appId)}
                className={`flex h-9 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-[13px] hover:bg-sunken ${expanded ? "bg-sunken" : ""}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <AppMark src={actions[0]?.iconSrc} name={name} className="h-5 w-5" />
                  <span className="truncate font-medium">{name}</span>
                </span>
                <span className="font-mono text-[11px] text-muted">{actions.length}</span>
              </button>
              {expanded ? (
                <div className="ml-4 grid gap-px border-l border-line py-1 pl-1.5">
                  {visible.some((action) => action.featured) ? <p className="eyebrow px-1.5 pt-1">Featured</p> : null}
                  {sortFeatured(visible).map((action, position, list) => (
                    <Fragment key={action.id}>
                      {position > 0 && list[position - 1]?.featured && !action.featured ? <p className="eyebrow px-1.5 pt-2">All actions</p> : null}
                      <button
                        type="button"
                        onClick={() => onPick(action)}
                        title={[action.description, `${action.method} ${action.path}`].filter(Boolean).join("\n")}
                        className="group flex min-w-0 items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-ember/10"
                      >
                        <MethodBadge method={action.method} />
                        <span className="truncate group-hover:text-ember">{actionName(action)}</span>
                      </button>
                    </Fragment>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function Legend() {
  return (
    <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-3 rounded-md border border-line bg-surface/90 px-2.5 py-1 font-mono text-[10.5px] text-muted backdrop-blur">
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded bg-ok" />
        success
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded bg-bad" />
        failure
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded bg-muted" />
        always
      </span>
    </div>
  );
}

function matchesAction(action: OperationChoice, needle: string) {
  return [action.method, action.path, action.operationId, action.summary, action.label, action.description].join(" ").toLowerCase().includes(needle);
}

function actionName(action: OperationChoice) {
  return action.label || action.summary || action.path;
}

function sortFeatured(actions: OperationChoice[]) {
  return [...actions.filter((action) => action.featured), ...actions.filter((action) => !action.featured)];
}

function RunList({ runs, workflowId }: { runs: RunLink[]; workflowId?: string }) {
  if (!workflowId) return null;
  return (
    <div className="grid gap-1 border-t border-line pt-4">
      <div className="mb-1 flex items-center justify-between">
        <p className="eyebrow">Recent runs</p>
        <Link href={`/workflows/${workflowId}/runs`} className="text-[11px] text-muted hover:text-ember">
          All runs
        </Link>
      </div>
      {runs.length === 0 ? <p className="hint">No runs yet. Execute to try it.</p> : null}
      {runs.map((run) => (
        <Link key={run.id} href={`/workflows/${workflowId}/runs/${run.id}`} className="-mx-2 flex items-center justify-between rounded px-2 py-1 hover:bg-sunken">
          <StatusBadge status={run.status} />
          <span className="font-mono text-[11px] text-muted">{run.createdAt}</span>
        </Link>
      ))}
    </div>
  );
}

function CopyUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-start gap-2">
      <p className="code min-w-0 flex-1 break-all !p-2">{url}</p>
      <button
        type="button"
        className="btn btn-sm shrink-0"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
          } catch {
            const area = document.createElement("textarea");
            area.value = url;
            document.body.appendChild(area);
            area.select();
            document.execCommand("copy");
            area.remove();
          }
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function pinnedSamples(steps: StepDraft[], keys: string[]) {
  const samples: Record<string, unknown> = {};
  for (const step of steps) {
    if (!keys.includes(step.stepKey) || !step.pinned?.trim()) continue;
    try {
      samples[step.stepKey] = JSON.parse(step.pinned);
    } catch {
      samples[step.stepKey] = {};
    }
  }
  return samples;
}

function RelayFields({
  kind,
  config,
  credentials,
  onChange,
}: {
  kind: "email" | "notify";
  config: string;
  credentials: { id: string; name: string; authType?: string }[];
  onChange: (config: string) => void;
}) {
  const current = readConfig(config);
  const wanted = kind === "email" ? "smtp" : "webhook";
  const options = credentials.filter((credential) => credential.authType === wanted);
  const set = (patch: Record<string, string>) => onChange(JSON.stringify({ ...current, ...patch }, null, 2));
  return (
    <div className="grid gap-2">
      <label className="label" htmlFor="relay-credential">
        {kind === "email" ? "SMTP relay" : "Webhook"}
      </label>
      <select id="relay-credential" className="field" value={String(current.credentialId ?? "")} onChange={(event) => set({ credentialId: event.target.value })}>
        <option value="">Choose one</option>
        {options.map((credential) => (
          <option key={credential.id} value={credential.id}>
            {credential.name}
          </option>
        ))}
      </select>
      {options.length === 0 ? <p className="hint">Add one under Apps → Mail and webhooks. The secret is saved there and is not shown again.</p> : null}
      {kind === "email" ? (
        <>
          <input className="field" aria-label="To" placeholder="To" value={String(current.to ?? "")} onChange={(event) => set({ to: event.target.value })} />
          <input className="field" aria-label="Subject" placeholder="Subject" value={String(current.subject ?? "")} onChange={(event) => set({ subject: event.target.value })} />
        </>
      ) : (
        <input className="field" aria-label="Title" placeholder="Title" value={String(current.title ?? "")} onChange={(event) => set({ title: event.target.value })} />
      )}
      <textarea className="field min-h-24" aria-label="Message" placeholder="Message" value={String(current.text ?? "")} onChange={(event) => set({ text: event.target.value })} />
      <p className="hint">Use {"{{trigger.body}}"} and {"{{steps.key.json}}"} in the message. Email uses the relay’s from address. Notify posts to Discord, Slack, ntfy, Gotify, or a generic JSON webhook.</p>
    </div>
  );
}

function readConfig(source: string): Record<string, unknown> {
  try {
    const value = JSON.parse(source) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function portFor(step?: StepDraft) {
  if (step?.kind === "loop") return "each";
  if (step?.kind === "switch") return "default";
  return "";
}

function triggerLabel(trigger: TriggerType) {
  if (trigger === "webhook") return "Webhook";
  if (trigger === "cron") return "Schedule";
  if (trigger === "form") return "Form";
  if (trigger === "error") return "On error";
  if (trigger === "poll") return "App event";
  if (trigger === "imap") return "Email";
  return "Manual";
}
