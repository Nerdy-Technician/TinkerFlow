"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { restoreWorkflowVersion, saveWorkflow } from "@/lib/actions/workflows";
import { loadDebugRuns, type DebugRun, type DebugStep } from "@/lib/actions/debug";
import { testStep } from "@/lib/actions/test-step";
import { emptyHistory, record, redo, shouldRecord, stepStatuses, undo } from "@/lib/workflows/editor-state";
import { checkSampleBody } from "@/lib/workflows/sample-body";
import { productionChecklist } from "@/lib/workflows/checklist";
import { conditionOperators, type ConditionOperator } from "@/lib/runner/condition";
import { sampleExpressions } from "@/lib/workflows/fields";
import { renameInEdges } from "@/lib/workflows/graph";
import { actionKeyBase, keyIsAutomatic, uniqueStepKey } from "@/lib/workflows/step-key";
import { variableSuggestions } from "@/lib/workflows/inputs";
import { stepKinds, type FormAccess, type FormField, type FormOptions } from "@/lib/workflows/types";
import type { EdgeDraft, EdgeOutcome, OperationChoice, StepDraft, TriggerType, WorkflowDraft } from "@/lib/workflows/types";
import { hasChanges, type DraftChanges } from "@/lib/workflows/publish";
import { ActionSelect } from "./action-select";
import { FormDesigner, FormFieldInspector, FormSettingsInspector } from "./form-designer";
import { AppMark } from "./app-mark";
import { builtinConfig, builtinLabels, builtinMarks, BuiltinMark, triggerIcons, triggerLabel, type BuiltinKind } from "./editor/catalog";
import { DebugPanel } from "./editor/debug-panel";
import { InputsEditor, OutputsEditor, WorkflowCallFields, type CallableWorkflow } from "./editor/workflow-io";
import { LeftPanel } from "./editor/left-panel";
import { FlowCanvas, type CanvasSelection, type DragPayload, type FitOptions } from "./flow-canvas";
import { StepInputs } from "./step-inputs";
import { Icon, MethodBadge, StatusBadge, type IconName } from "./ui";

const STEP_GAP = 130;

type Snapshot = { steps: StepDraft[]; edges: EdgeDraft[] };

const emptyTemplate = `{
  "path": {},
  "query": {},
  "body": {}
}`;

const operatorLabels: Record<ConditionOperator, string> = {
  equals: "equals",
  not_equals: "does not equal",
  contains: "contains",
  exists: "has a value",
  not_exists: "is empty",
  gt: "is greater than",
  lt: "is less than",
};


type RunLink = { id: string; status: string; createdAt: string };

export function WorkflowEditor({
  workflow,
  operations,
  webhookUrl,
  runs = [],
  runAction,
  publish,
  duplicateAction,
  deleteAction,
  variableNames = [],
  credentials = [],
  versions = [],
  tenants = [],
  people = [],
  workflowChoices = [],
  pools = [],
  notifications = { email: false, channel: false },
  readOnly = false,
}: {
  workflow: WorkflowDraft;
  operations: OperationChoice[];
  credentials?: { id: string; name: string; authType?: string; integrationId: string | null }[];
  versions?: { id: string; name: string; number?: number; createdAt: string; steps: { stepKey: string; kind: string }[] }[];
  publish?: { action?: (formData: FormData) => void | Promise<void>; version: number; publishedAt: string | null; publishedBy: string; changes: DraftChanges | null };
  tenants?: { id: string; name: string }[];
  people?: { label: string; value: string }[];
  workflowChoices?: CallableWorkflow[];
  pools?: { name: string; online: number }[];
  notifications?: { email: boolean; channel: boolean };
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
  const [errorWorkflowId, setErrorWorkflowId] = useState(workflow.errorWorkflowId ?? "");
  const [minutesSaved, setMinutesSaved] = useState(String(workflow.minutesSaved ?? 0));
  const [retryAttempts, setRetryAttempts] = useState(String(workflow.retryAttempts ?? 0));
  const [retryDelaySeconds, setRetryDelaySeconds] = useState(String(workflow.retryDelaySeconds ?? 60));
  const [inputs, setInputs] = useState(workflow.inputs ?? []);
  const [outputs, setOutputs] = useState(workflow.outputs ?? []);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [webhookAdvanced, setWebhookAdvanced] = useState((workflow.webhookResponse ?? "immediate") !== "immediate" || (workflow.webhookVerify ?? "path") !== "path");
  const [compareId, setCompareId] = useState<string | null>(null);
  const [sampleBody, setSampleBody] = useState("{\n}");
  const [testOutput, setTestOutput] = useState("");
  const [selection, setSelection] = useState<CanvasSelection>({ kind: "none" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [mode, setMode] = useState<"build" | "debug">("build");
  const [stepTab, setStepTab] = useState<"Setup" | "Configuration">("Setup");
  const [triggerTab, setTriggerTab] = useState<"Setup" | "Settings">("Setup");
  const [debugRuns, setDebugRuns] = useState<DebugRun[] | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [debugNow, setDebugNow] = useState(() => new Date(0));
  const [history, setHistory] = useState(() => emptyHistory<Snapshot>());
  const formRef = useRef<HTMLFormElement>(null);
  const flowRef = useRef<{ fitView: (options?: FitOptions) => void } | null>(null);
  const lastRecorded = useRef<{ key: string | undefined; at: number } | null>(null);
  const selectedRun = debugRuns?.find((run) => run.id === selectedRunId) ?? null;
  // Steps can only change in Build mode with the canvas showing.
  const canvasEditable = !readOnly && mode === "build" && !(trigger === "form" && design === "form");
  const canUndo = canvasEditable && history.past.length > 0;
  const canRedo = canvasEditable && history.future.length > 0;

  // Every change goes through here so it can be undone. Structural changes are always
  // their own step; typing in one field (key) within a second is one step.
  function remember(key?: string) {
    const now = Date.now();
    if (shouldRecord(lastRecorded.current, key, now)) setHistory((current) => record(current, { steps, edges }));
    lastRecorded.current = { key, at: now };
  }

  function doUndo() {
    if (!canvasEditable) return;
    const back = undo(history, { steps, edges });
    if (!back) return;
    setHistory(back.history);
    setSteps(back.value.steps);
    setEdges(back.value.edges);
    lastRecorded.current = null;
    setSelection({ kind: "none" });
  }

  function doRedo() {
    if (!canvasEditable) return;
    const forward = redo(history, { steps, edges });
    if (!forward) return;
    setHistory(forward.history);
    setSteps(forward.value.steps);
    setEdges(forward.value.edges);
    lastRecorded.current = null;
    setSelection({ kind: "none" });
  }

  async function openDebug() {
    setMode("debug");
    setSelection({ kind: "none" });
    if (!workflow.id) return;
    setDebugRuns(null);
    let loaded: DebugRun[] = [];
    try {
      loaded = await loadDebugRuns(workflow.id);
    } catch {
      setError("Couldn't load this workflow's runs. Try Debug again.");
    }
    setDebugNow(new Date());
    setDebugRuns(loaded);
    setSelectedRunId((current) => current ?? loaded[0]?.id ?? null);
  }

  async function runTest(step: StepDraft) {
    const problem = checkSampleBody(sampleBody);
    if (problem) {
      setTestOutput(problem);
      return;
    }
    const pins: Record<string, unknown> = {};
    for (const other of steps) {
      if (!other.pinned?.trim() || other.stepKey === step.stepKey) continue;
      try {
        pins[other.stepKey] = JSON.parse(other.pinned);
      } catch {
        setTestOutput(`The pinned sample on ${other.stepKey} is not JSON.`);
        return;
      }
    }
    setTesting(true);
    const result = await testStep({ step: { ...step, pinned: "" }, triggerBody: sampleBody, pins });
    setTesting(false);
    setTestOutput(result.error ?? JSON.stringify(result.output, null, 2));
  }

  function nextKey(base: string) {
    let key = base;
    let suffix = 2;
    while (steps.some((step) => step.stepKey === key)) {
      key = `${base}${suffix}`;
      suffix += 1;
    }
    return key;
  }

  // New steps go after the selected step (and link from it), or at the end of the row.
  function placeNew(position?: { x: number; y: number }) {
    const anchor = selection.kind === "step" ? steps[selection.index] : undefined;
    const from = position ? null : (anchor?.stepKey ?? (selection.kind === "trigger" ? "trigger" : null));
    const furthest = Math.max(0, ...steps.map((step) => step.x ?? 0));
    const x = position?.x ?? (anchor ? (anchor.x ?? 0) + STEP_GAP : furthest + STEP_GAP);
    const y = position?.y ?? anchor?.y ?? 0;
    return { from, x, y };
  }

  function addStep(step: StepDraft, from: string | null) {
    remember();
    setSteps([...steps, step]);
    if (from) setEdges([...edges, { from, to: step.stepKey, on: from === "trigger" ? "always" : "success", port: portFor(steps.find((item) => item.stepKey === from)) }]);
    setSelection({ kind: "step", index: steps.length });
    setStepTab(step.kind === "action" ? "Configuration" : "Configuration");
    setMode("build");
  }

  function addOperation(operation: OperationChoice, position?: { x: number; y: number }) {
    const { from, x, y } = placeNew(position);
    addStep({ stepKey: nextKey(actionKeyBase(operation)), kind: "action", operationId: operation.id, credentialId: "", config: "{}", inputTemplate: emptyTemplate, retries: 0, timeoutMs: 30000, x, y }, from);
  }

  function addBuiltin(kind: BuiltinKind, position?: { x: number; y: number }) {
    const { from, x, y } = placeNew(position);
    addStep({ stepKey: nextKey(kind), kind, operationId: "", credentialId: "", config: builtinConfig[kind], inputTemplate: "{}", retries: 0, timeoutMs: 30000, x, y }, from);
  }

  function addWorkflowCall(target: CallableWorkflow) {
    const { from, x, y } = placeNew();
    const config = JSON.stringify({ workflowId: target.id, input: Object.fromEntries((target.inputs ?? []).map((field) => [field.name, ""])) }, null, 2);
    const base = target.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "workflow";
    addStep({ stepKey: nextKey(base), kind: "workflow", operationId: "", credentialId: "", config, inputTemplate: "{}", retries: 0, timeoutMs: 30000, x, y }, from);
  }

  function dropOnCanvas(payload: DragPayload, position: { x: number; y: number }) {
    if (payload.kind === "action") {
      const operation = operations.find((item) => item.id === payload.operationId);
      if (operation) addOperation(operation, position);
    } else if ((stepKinds as readonly string[]).includes(payload.builtin) && payload.builtin !== "action") {
      addBuiltin(payload.builtin as BuiltinKind, position);
    }
  }

  function duplicateStep(index: number) {
    const source = steps[index];
    if (!source) return;
    remember();
    const copy = { ...source, stepKey: nextKey(source.stepKey.replace(/\d+$/, "") || "step"), keyManual: false, x: (source.x ?? 0) + 40, y: (source.y ?? 0) + 90 };
    setSteps([...steps, copy]);
    setSelection({ kind: "step", index: steps.length });
  }

  function deleteSelection() {
    if (!canvasEditable) return;
    if (selection.kind === "step") removeStep(selection.index);
    if (selection.kind === "edge") {
      remember();
      setEdges((current) => current.filter((_, other) => other !== selection.index));
      setSelection({ kind: "none" });
    }
  }

  // Keyboard: Delete, Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Escape. Not while typing in a field.
  const keys = useRef({ deleteSelection, doUndo, doRedo });
  useEffect(() => {
    keys.current = { deleteSelection, doUndo, doRedo };
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target?.closest("input, textarea, select, [contenteditable=true]"));
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!readOnly) formRef.current?.requestSubmit();
      } else if (typing) {
        return;
      } else if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (readOnly) return;
        if (event.shiftKey) keys.current.doRedo();
        else keys.current.doUndo();
      } else if ((event.key === "Delete" || event.key === "Backspace") && !readOnly) {
        keys.current.deleteSelection();
      } else if (event.key === "Escape") {
        setSelection({ kind: "none" });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly]);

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
    remember("x" in patch || "y" in patch ? undefined : `step:${index}:${Object.keys(patch).sort().join(",")}`);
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
    remember();
    const key = steps[index]?.stepKey;
    setSteps((current) => current.filter((_, other) => other !== index));
    setEdges((current) => current.filter((edge) => edge.from !== key && edge.to !== key));
    setSelection({ kind: "none" });
  }

  function connect(from: string, to: string) {
    if (from === to) return;
    const on: EdgeOutcome = from === "trigger" ? "always" : "success";
    const port = portFor(steps.find((step) => step.stepKey === from));
    if (edges.some((edge) => edge.from === from && edge.to === to && edge.on === on && (edge.port ?? "") === port)) return;
    remember();
    setEdges([...edges, { from, to, on, port }]);
    setSelection({ kind: "edge", index: edges.length });
  }

  function updateEdge(index: number, patch: Partial<EdgeDraft>) {
    remember(`edge:${index}:${Object.keys(patch).sort().join(",")}`);
    setEdges((current) => current.map((edge, other) => (other === index ? { ...edge, ...patch } : edge)));
  }

  const selectedStep = selection.kind === "step" ? steps[selection.index] : undefined;
  const previewScope = {
    trigger: { body: readSample(sampleBody) },
    steps: Object.fromEntries(Object.entries(pinnedSamples(steps, steps.map((step) => step.stepKey))).map(([key, json]) => [key, { json }])),
    vars: Object.fromEntries(variableNames.map((name) => [name, `‹${name}›`])),
  };
  const selectedOperation = operations.find((operation) => operation.id === selectedStep?.operationId);
  const checklist = productionChecklist({
    stepCount: steps.length,
    errorWorkflowId,
    errorListeners: workflowChoices.filter((choice) => choice.triggerType === "error").length,
    minutesSaved: Number(minutesSaved) || 0,
    notifications,
    lastRunStatus: runs[0]?.status ?? null,
    missingCredentials: steps
      .filter((step) => {
        if (step.kind !== "action" || step.credentialId) return false;
        const operation = operations.find((item) => item.id === step.operationId);
        return Boolean(operation) && !operation!.hasSecret && operation!.authType !== "none";
      })
      .map((step) => step.stepKey),
    trigger,
  });
  const checklistDone = checklist.filter((item) => item.done).length;
  const poolChoices = pools.some((pool) => pool.name === workerLabel) ? pools : [...pools, { name: workerLabel, online: 0 }];
  const currentPool = poolChoices.find((pool) => pool.name === workerLabel);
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
      ref={formRef}
      className="flex h-full min-h-0 flex-col lg:flex-row"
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
          errorWorkflowId,
          minutesSaved: Number(minutesSaved) || 0,
          retryAttempts: Number(retryAttempts) || 0,
          retryDelaySeconds: Number(retryDelaySeconds) || 60,
          inputs,
          outputs,
          steps,
          edges,
        });
        setSaving(false);
        setError(result?.error ?? null);
      }}
    >
      {/* Enter in any field saves. Without this, the first submit button (Execute) would start a run. */}
      <button type="submit" hidden disabled={readOnly || saving} tabIndex={-1} aria-hidden />
      {trigger === "form" && design === "form" ? null : (
        <LeftPanel
          operations={operations}
          trigger={trigger}
          variables={variableSuggestions(selectedStep ? upstream(selectedStep.stepKey) : steps.map((step) => step.stepKey), variableNames)}
          readOnly={readOnly}
          onAction={addOperation}
          onBuiltin={addBuiltin}
          workflows={workflowChoices}
          onWorkflow={addWorkflowCall}
          previewScope={previewScope}
          onTrigger={(next) => {
            setTrigger(next);
            setSelection({ kind: "trigger" });
            if (next === "form") setDesign("form");
          }}
        />
      )}

      <div className="relative min-h-96 min-w-0 flex-1 bg-bg">
        {trigger === "form" && design === "form" ? (
          <div className="h-full pt-14">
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
          </div>
        ) : (
          <FlowCanvas
            trigger={{ label: triggerLabel(trigger), icon: triggerIcons[trigger] }}
            steps={steps.map((step) => {
              const operation = operations.find((item) => item.id === step.operationId);
              return {
                key: step.stepKey,
                label: step.stepKey || "unnamed",
                detail: step.kind === "action" ? (operation ? operation.label || operation.summary || `${operation.method} ${operation.path}` : undefined) : builtinLabels[step.kind],
                iconSrc: operation?.iconSrc,
                appName: operation?.integrationName,
                mark: step.kind === "action" ? undefined : builtinMarks[step.kind].icon,
                markTone: step.kind === "action" ? undefined : builtinMarks[step.kind].tone,
                x: step.x ?? 0,
                y: step.y ?? 0,
              };
            })}
            edges={edges}
            selection={selection}
            statuses={mode === "debug" && selectedRun ? stepStatuses(selectedRun.steps) : undefined}
            readOnly={readOnly || mode === "debug"}
            onSelect={setSelection}
            onMove={(index, x, y) => updateStep(index, { x, y })}
            onConnect={connect}
            onDuplicate={duplicateStep}
            onRemove={removeStep}
            onDrop={dropOnCanvas}
            onReady={(instance) => {
              flowRef.current = instance;
            }}
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3">
          <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-lg bg-bg/80 pr-1 backdrop-blur">
            <Link href="/workflows" className="btn btn-ghost btn-sm !px-1.5" title="Back to workflows">
              <Icon name="back" className="h-4 w-4" />
              <span className="sr-only">Workflows</span>
            </Link>
            <Icon name="pencil" className="h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Untitled workflow"
              aria-label="Workflow name"
              readOnly={readOnly}
              className="h-8 w-72 max-w-[40vw] min-w-0 rounded-md border border-transparent bg-transparent px-1 text-[17px] font-semibold outline-none hover:border-line focus:border-ember focus:ring-2 focus:ring-ember/20"
            />
            {readOnly ? <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted uppercase">read only</span> : null}
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            {trigger === "form" ? (
              <div className="segmented shadow-sm" role="group" aria-label="Designer">
                <button
                  type="button"
                  data-active={design === "form"}
                  onClick={() => {
                    setDesign("form");
                    setSelection({ kind: "none" });
                  }}
                >
                  Form
                </button>
                <button type="button" data-active={design === "canvas"} onClick={() => setDesign("canvas")}>
                  Workflow
                </button>
              </div>
            ) : null}
            <div className="segmented shadow-sm" role="group" aria-label="Mode">
              <button type="button" data-active={mode === "build"} onClick={() => setMode("build")} className="gap-1.5">
                <Icon name="wrench" className="h-3.5 w-3.5" />
                Build
              </button>
              <button type="button" data-active={mode === "debug"} onClick={openDebug} className="gap-1.5" disabled={!workflow.id}>
                <Icon name="bug" className="h-3.5 w-3.5" />
                Debug
              </button>
            </div>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            {workflow.id ? (
              <details className="relative">
                <summary
                  title={`${checklistDone} of ${checklist.length} production checks pass`}
                  className={`flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-full border bg-surface px-3 text-xs shadow-sm ${checklistDone === checklist.length ? "border-ok/40" : "border-line"}`}
                >
                  <Icon name="stamp" className={`h-3.5 w-3.5 ${checklistDone === checklist.length ? "text-ok" : "text-muted"}`} />
                  <span className="font-mono">
                    {checklistDone}/{checklist.length}
                  </span>
                  <span className="sr-only">production checklist</span>
                </summary>
                <div className="absolute right-0 z-30 mt-1 grid w-80 gap-1 rounded-lg border border-line bg-surface p-2 shadow-lg">
                  <p className="px-1.5 pt-1 text-[13px] font-semibold">Before going live</p>
                  <p className="hint px-1.5 pb-1">Things to check before this runs unattended.</p>
                  {checklist.map((item) => {
                    const body = (
                      <>
                        <span className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${item.done ? "border-ok bg-ok/15 text-ok" : "border-line-strong text-transparent"}`}>✓</span>
                        <span className="min-w-0">
                          <span className="block text-[13px]">{item.label}</span>
                          <span className="block text-[11px] text-muted">{item.detail}</span>
                        </span>
                      </>
                    );
                    return item.href ? (
                      <Link key={item.id} href={item.href} target="_blank" className="flex items-start gap-2 rounded px-1.5 py-1 hover:bg-sunken">
                        {body}
                      </Link>
                    ) : (
                      <button
                        key={item.id}
                        type="button"
                        className="flex items-start gap-2 rounded px-1.5 py-1 text-left hover:bg-sunken"
                        onClick={(event) => {
                          event.currentTarget.closest("details")?.removeAttribute("open");
                          if (item.target === "settings") {
                            setSelection({ kind: "trigger" });
                            setTriggerTab("Settings");
                          }
                        }}
                      >
                        {body}
                      </button>
                    );
                  })}
                </div>
              </details>
            ) : null}
            <details className="relative">
              <summary
                title="Worker pool: where this workflow runs"
                className="flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs shadow-sm"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${currentPool && currentPool.online > 0 ? "bg-ok" : "bg-warn"}`} />
                <span className="text-muted">Runs on</span>
                <span className="font-mono">{workerLabel || "Default"}</span>
              </summary>
              <div className="absolute right-0 z-30 mt-1 grid w-64 gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-lg">
                <p className="hint px-2 py-1">Where this workflow runs. A pool is a worker&apos;s WORKER_LABELS.</p>
                {poolChoices.map((pool) => (
                  <button
                    key={pool.name || "default"}
                    type="button"
                    disabled={readOnly}
                    aria-pressed={pool.name === workerLabel}
                    onClick={(event) => {
                      setWorkerLabel(pool.name);
                      event.currentTarget.closest("details")?.removeAttribute("open");
                    }}
                    className={`flex items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-sunken ${pool.name === workerLabel ? "bg-ember/10 text-ember" : ""}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${pool.online > 0 ? "bg-ok" : "bg-warn"}`} />
                    <span className="min-w-0 flex-1 truncate font-mono">{pool.name || "Default"}</span>
                    <span className="text-[11px] text-muted">{pool.online > 0 ? `${pool.online} online` : "no worker"}</span>
                  </button>
                ))}
                <label className="mt-1 grid gap-1 border-t border-line px-2 pt-2 pb-1">
                  <span className="label">Other pool</span>
                  <input
                    className="field !h-8 font-mono"
                    placeholder="acme"
                    disabled={readOnly}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      setWorkerLabel(event.currentTarget.value.trim());
                      event.currentTarget.value = "";
                      event.currentTarget.closest("details")?.removeAttribute("open");
                    }}
                  />
                  <span className="hint">Press Enter. A worker with that label has to be running.</span>
                </label>
              </div>
            </details>
            <details className="relative">
              <summary className="btn btn-sm list-none !px-2 shadow-sm" title="More">
                <Icon name="more" className="h-4 w-4" />
              </summary>
              <div className="absolute right-0 z-30 mt-1 grid w-48 gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-lg">
                {workflow.id ? (
                  <Link href={`/workflows/${workflow.id}/runs`} className="rounded px-2 py-1.5 text-[13px] hover:bg-sunken">
                    All runs
                  </Link>
                ) : null}
                {workflow.id ? (
                  <a href={`/api/workflows/${workflow.id}/export`} className="rounded px-2 py-1.5 text-[13px] hover:bg-sunken">
                    Export JSON
                  </a>
                ) : null}
                {duplicateAction && !readOnly ? (
                  <button type="button" className="rounded px-2 py-1.5 text-left text-[13px] hover:bg-sunken" onClick={() => duplicateAction(new FormData())}>
                    Duplicate
                  </button>
                ) : null}
                {deleteAction && !readOnly ? (
                  <button
                    type="button"
                    className="rounded px-2 py-1.5 text-left text-[13px] text-bad hover:bg-bad/10"
                    onClick={() => {
                      if (window.confirm(`Delete ${name || "this workflow"} and its run history?`)) deleteAction(new FormData());
                    }}
                  >
                    Delete workflow
                  </button>
                ) : null}
              </div>
            </details>
          </div>
        </div>

        {trigger === "form" && design === "form" ? null : <Legend />}

        {steps.length === 0 && !(trigger === "form" && design === "form") ? (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto mt-16 w-fit rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-muted shadow-sm">
            Drag a tile or an app action onto the canvas. Drag from a dot to link steps.
          </p>
        ) : null}

        {error ? (
          <p className="notice notice-bad absolute top-16 left-1/2 max-w-md -translate-x-1/2 shadow-sm" role="alert">
            {error}
          </p>
        ) : null}

        <div className="absolute bottom-4 left-1/2 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-1 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          {runAction ? (
            <button
              formAction={runAction}
              className="btn btn-primary btn-sm !h-9 !w-9 !p-0"
              title="Execute the saved workflow with the sample input"
              onClick={(event) => {
                const problem = checkSampleBody(sampleBody);
                if (problem) {
                  event.preventDefault();
                  setError(problem);
                }
              }}
            >
              <Icon name="play" className="h-4 w-4" />
              <span className="sr-only">Execute</span>
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-ghost btn-sm !h-9 !w-9 !p-0"
            title={selectedStep ? `Test ${selectedStep.stepKey} with the sample input` : "Select a step to test it"}
            disabled={!selectedStep || readOnly}
            onClick={() => selectedStep && runTest(selectedStep)}
          >
            <Icon name="runner" className="h-4 w-4" />
            <span className="sr-only">Test the selected step</span>
          </button>
          <input
            name="sampleBody"
            value={sampleBody}
            onChange={(event) => setSampleBody(event.target.value)}
            placeholder='Sample input, e.g. {"id": 1}'
            aria-label="Sample input"
            title="Sent as the trigger body when you execute or test"
            className="field !h-9 w-56 font-mono !text-xs"
          />
          {readOnly ? null : (
            <button type="submit" className="btn btn-sm !h-9 gap-1.5" disabled={saving} title="Save the draft (Ctrl+S)">
              <Icon name="save" className="h-4 w-4" />
              {saving ? "Saving…" : "Save"}
            </button>
          )}
          {publish?.action && workflow.id ? (
            <button
              formAction={publish.action}
              formNoValidate
              className="btn btn-sm !h-9"
              disabled={saving || canUndo || (publish.changes !== null && !hasChanges(publish.changes))}
              title={canUndo ? "Save your changes first, then publish" : "Make the saved draft the version triggers run"}
            >
              Publish
            </button>
          ) : null}
          {publish && workflow.id ? <PublishStatus publish={publish} unsaved={canUndo} /> : null}
          <span className="mx-1 h-6 w-px bg-line" />
          <ToolButton icon="undo" label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={doUndo} />
          <ToolButton icon="redo" label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={doRedo} />
          <ToolButton icon="fit" label="Fit to screen" onClick={() => flowRef.current?.fitView({ padding: 0.35, maxZoom: 1.2, duration: 200 })} />
          <ToolButton icon="trash" label="Delete selected (Delete)" disabled={!canvasEditable || (selection.kind !== "step" && selection.kind !== "edge")} onClick={deleteSelection} />
          <details className="relative">
            <summary className="btn btn-ghost btn-sm list-none !h-9 !w-9 !p-0" title="Version history">
              <Icon name="history" className="h-4 w-4" />
            </summary>
            <div className="absolute right-0 bottom-11 z-30 grid w-80 gap-2 rounded-lg border border-line bg-surface p-3 shadow-lg">
              {versions.length === 0 ? <p className="hint">Versions appear here each time you save.</p> : null}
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
                            <span className={`truncate ${version.number ? "font-semibold text-ok" : ""}`}>{version.name}</span>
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
            </div>
          </details>
        </div>
      </div>

      {trigger === "form" && design === "form" ? (
        <aside className="max-h-[50vh] w-full shrink-0 overflow-auto border-t border-line bg-surface lg:max-h-none lg:w-[22rem] lg:border-t-0 lg:border-l">
          {trigger === "form" && design === "form" && typeof formFocus === "number" && formFields[formFocus] ? (
            <FormFieldInspector
              field={formFields[formFocus]}
              fields={formFields}
              operations={operations}
              workflows={workflowChoices}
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
          ) : null}
        </aside>
      ) : mode === "debug" ? (
        <aside className="max-h-[50vh] w-full shrink-0 overflow-auto border-t border-line bg-surface lg:max-h-none lg:w-[22rem] lg:border-t-0 lg:border-l">
          {selection.kind === "step" && selectedStep && selectedRun ? (
            <RunStepDetail
              stepKey={selectedStep.stepKey}
              step={selectedRun.steps.filter((item) => item.stepKey === selectedStep.stepKey).at(-1)}
              onBack={() => setSelection({ kind: "none" })}
            />
          ) : (
            <DebugPanel
              runs={debugRuns ?? []}
              stepKeys={steps.map((step) => step.stepKey)}
              selectedId={selectedRunId}
              loading={debugRuns === null}
              now={debugNow}
              onSelect={setSelectedRunId}
            />
          )}
        </aside>
      ) : selection.kind === "none" ? null : (
        <aside className="flex max-h-[60vh] w-full shrink-0 flex-col border-t border-line bg-surface lg:max-h-none lg:w-[24rem] lg:border-t-0 lg:border-l">
          {selection.kind === "trigger" ? (
            <Inspector
              kicker="Trigger"
              title={triggerLabel(trigger)}
              icon={triggerIcons[trigger]}
              tabs={["Setup", "Settings"]}
              tab={triggerTab}
              onTab={(next) => setTriggerTab(next as "Setup" | "Settings")}
              onClose={() => setSelection({ kind: "none" })}
            >
              {triggerTab === "Setup" ? (
                <>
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
                  <p className="hint">POST JSON here. The body is available as {"{{trigger.body}}"}.</p>
                  <AdvancedToggle open={webhookAdvanced} onToggle={() => setWebhookAdvanced(!webhookAdvanced)} summary={`${webhookResponse === "step" ? "Waits for a Respond step" : "Answers 202"} · ${webhookVerify === "path" ? "URL token" : webhookVerify === "header" ? "Header token" : "HMAC"}`} />
                  {webhookAdvanced ? (
                  <>
                  <label htmlFor="webhook-response" className="label">
                    Response
                  </label>
                  <select id="webhook-response" className="field" value={webhookResponse} onChange={(event) => setWebhookResponse(event.target.value as "immediate" | "step")}>
                    <option value="immediate">Queue and answer 202</option>
                    <option value="step">Wait for a Respond step</option>
                  </select>
                  <p className="hint">A Respond step sets the status and body the caller gets back.</p>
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
                  </>
                  ) : null}
                </div>
              ) : null}
              {trigger === "webhook" && !webhookUrl ? <p className="hint">Save the workflow to get a webhook URL.</p> : null}
              {trigger === "error" ? <p className="hint">This workflow runs when any other workflow fails. To catch only some, use a different trigger and pick this workflow as their error workflow in Settings instead. The payload is {"{{trigger.body}}"} with workflowId, workflowName, runId, tenantId and error. A failure here does not start another error workflow.</p> : null}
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
                  <p className="hint">With the trigger selected, adding an action links it as a starting step.</p>
                </>
              ) : (
                <>
              <div className="grid gap-1.5">
                <label htmlFor="workflow-folder" className="label">
                  Folder
                </label>
                <input id="workflow-folder" className="field" value={folder} onChange={(event) => setFolder(event.target.value)} placeholder="Customers / Acme" />
                <label htmlFor="workflow-tags" className="label">
                  Tags
                </label>
                <input id="workflow-tags" className="field" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="rmm, onboarding" />
              </div>
              {trigger === "error" ? null : (
                <div className="grid gap-1.5">
                  <label htmlFor="error-workflow" className="label">
                    Error workflow
                  </label>
                  <select id="error-workflow" className="field" value={errorWorkflowId} onChange={(event) => setErrorWorkflowId(event.target.value)}>
                    <option value="">None</option>
                    {workflowChoices.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.name}
                        {choice.triggerType === "error" ? " (runs for every failure)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="hint">
                    Runs when this workflow fails, with workflowId, workflowName, runId, tenantId and error in {"{{trigger.body}}"}.
                    {workflowChoices.some((choice) => choice.triggerType === "error") ? " Workflows triggered by any failure run as well." : ""}
                  </p>
                </div>
              )}
              <div className="grid gap-1.5">
                <label htmlFor="minutes-saved" className="label">
                  Minutes saved per run
                </label>
                <input id="minutes-saved" type="number" min={0} max={10080} className="field font-mono" value={minutesSaved} onChange={(event) => setMinutesSaved(event.target.value)} />
                <p className="hint">How long this takes by hand. Counted for each successful run.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <label htmlFor="retry-attempts" className="label">
                    Retry failed runs
                  </label>
                  <select id="retry-attempts" className="field" value={retryAttempts} onChange={(event) => setRetryAttempts(event.target.value)}>
                    <option value="0">Never</option>
                    {[1, 2, 3, 4, 5].map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? "time" : "times"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="retry-delay" className="label">
                    First retry after
                  </label>
                  <select id="retry-delay" className="field" value={retryDelaySeconds} onChange={(event) => setRetryDelaySeconds(event.target.value)} disabled={retryAttempts === "0"}>
                    {[
                      [30, "30 seconds"],
                      [60, "1 minute"],
                      [300, "5 minutes"],
                      [900, "15 minutes"],
                      [3600, "1 hour"],
                    ].map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="hint col-span-2">
                  Runs the whole workflow again, waiting twice as long each time. Error workflows and alerts wait for the last attempt, and a run that still fails goes to the dead-letter queue on the Runs page.
                </p>
              </div>
              <div className="grid gap-3 border-t border-line pt-3">
                <InputsEditor inputs={inputs} onChange={setInputs} disabled={readOnly} />
                <OutputsEditor outputs={outputs} onChange={setOutputs} disabled={readOnly} />
                <p className="hint">Other workflows call this one with a Sub-workflow step and get a form for these inputs. The API checks them too. Once declared, the workflow also shows under Your workflows in the palette.</p>
              </div>
              <AdvancedToggle
                open={showAdvanced}
                onToggle={() => setShowAdvanced(!showAdvanced)}
                summary={[
                  Number(maxConcurrent) > 0 ? `${maxConcurrent} at once` : "No limit",
                  tenantMode === "none" ? "No tenant" : tenantMode === "one" ? "One tenant" : "Each tenant",
                  workerLabel ? `Pool ${workerLabel}` : "Default pool",
                  isTemplate ? "Template" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
              {showAdvanced ? (
                <>
              <div className="grid gap-1.5">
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
                <input id="worker-pool" className="field font-mono" list="worker-pools" value={workerLabel} onChange={(event) => setWorkerLabel(event.target.value)} placeholder="Default" />
                <datalist id="worker-pools">
                  {pools.filter((pool) => pool.name).map((pool) => (
                    <option key={pool.name} value={pool.name} />
                  ))}
                </datalist>
                <p className="hint">Blank runs on the worker with no WORKER_LABELS. A named pool runs only on a worker that lists it. A step can name another pool, and that worker has to have it too, because a run stays on one worker.</p>
              </div>
                </>
              ) : null}
                  <RunList runs={runs} workflowId={workflow.id} />
                </>
              )}
            </Inspector>
          ) : null}

          {selection.kind === "step" && selectedStep ? (
            <Inspector
              kicker={selectedStep.kind === "action" ? (selectedOperation?.integrationName ?? "Action") : builtinLabels[selectedStep.kind]}
              title={<span className="font-mono">{selectedStep.stepKey || "unnamed"}</span>}
              lead={selectedStep.kind === "action" ? (selectedOperation ? <AppMark src={selectedOperation.iconSrc} name={selectedOperation.integrationName} className="h-8 w-8" /> : undefined) : <BuiltinMark kind={selectedStep.kind} className="h-8 w-8" />}
              tabs={["Setup", "Configuration"]}
              tab={stepTab}
              onTab={(next) => setStepTab(next as "Setup" | "Configuration")}
              onClose={() => setSelection({ kind: "none" })}
              footer={
                readOnly ? null : (
                  <div className="grid gap-2">
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-primary flex-1 justify-center" onClick={() => runTest(selectedStep)} disabled={testing}>
                        {testing ? "Testing…" : "Test step"}
                      </button>
                      <button type="button" className="btn" title="Use the last result instead of calling the action" disabled={!testOutput} onClick={() => updateStep(selection.index, { pinned: testOutput })}>
                        Pin result
                      </button>
                    </div>
                    {testOutput ? <pre className="max-h-48 overflow-auto rounded-md border border-line bg-sunken p-2 font-mono text-[11px] whitespace-pre-wrap">{testOutput}</pre> : null}
                  </div>
                )
              }
            >
              {stepTab === "Setup" ? (
                <>
                  {selectedStep.kind === "action" ? (
              <div className="grid gap-1.5">
                <label htmlFor="step-operation" className="label">
                  Action
                </label>
                <ActionDropdown
                  operations={operations}
                  selected={selectedOperation}
                  disabled={readOnly}
                  onIntegration={(integrationId) => {
                    if (selectedOperation && selectedOperation.integrationId !== integrationId) updateStep(selection.index, { operationId: "" });
                  }}
                  onChange={(operationId) => changeOperation(selection.index, operationId)}
                />
                {selectedOperation?.description || selectedOperation?.summary ? <p className="hint">{selectedOperation.description || selectedOperation.summary}</p> : null}
              </div>
                  ) : null}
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
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="step-credential" className="label">
                    Authentication
                  </label>
                  <CredentialStatus step={selectedStep} operation={selectedOperation} />
                </div>
                <select id="step-credential" className="field" value={selectedStep.credentialId} onChange={(event) => updateStep(selection.index, { credentialId: event.target.value })}>
                  <option value="">App default</option>
                  {credentials.filter((credential) => !selectedOperation || !credential.integrationId || credential.integrationId === selectedOperation.integrationId).map((credential) => (
                    <option key={credential.id} value={credential.id}>
                      {credential.name}
                    </option>
                  ))}
                </select>
              </div>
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
                  {selectedStep.kind === "action" ? (
                    <button type="button" className="btn btn-sm w-full justify-center gap-1.5" onClick={() => setStepTab("Configuration")}>
                      <Icon name="sliders" className="h-3.5 w-3.5" />
                      Go to configuration
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  {selectedStep.kind === "email" || selectedStep.kind === "notify" ? (
              <RelayFields
                kind={selectedStep.kind}
                config={selectedStep.config}
                credentials={credentials}
                onChange={(config) => updateStep(selection.index, { config })}
              />
                  ) : selectedStep.kind !== "action" ? (
              <div className="grid gap-3">
                {selectedStep.kind === "workflow" ? (
                  <WorkflowCallFields config={selectedStep.config} workflows={workflowChoices} disabled={readOnly} onChange={(config) => updateStep(selection.index, { config })} />
                ) : null}
              <div className="grid gap-1.5">
                <label htmlFor="step-config" className="label">
                  {builtinLabels[selectedStep.kind]} settings
                </label>
                <textarea id="step-config" className="field min-h-40 font-mono text-xs" value={selectedStep.config} onChange={(event) => updateStep(selection.index, { config: event.target.value })} />
                <p className="hint">Loop outputs are each and done. Switch outputs are the case names, plus default. Code returns a value. JavaScript can say return input. Python assigns result.</p>
              </div>
              </div>
                  ) : null}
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
                  <details className="group rounded-md border border-line">
                    <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[13px] font-medium">
                      More options
                      <Icon name="back" className="h-3.5 w-3.5 -rotate-90 text-muted group-open:rotate-90" />
                    </summary>
                    <div className="grid gap-3 border-t border-line p-3">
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
                      </div>
                    </div>
                  </details>
                </>
              )}
            </Inspector>
          ) : null}

          {selection.kind === "edge" && selectedEdge ? (
            <EdgeInspector
              edge={selectedEdge}
              variables={variableSuggestions(selectedEdge.from === "trigger" ? [] : [selectedEdge.from, ...upstream(selectedEdge.from)], variableNames)}
              onChange={(patch) => updateEdge(selection.index, patch)}
              onRemove={() => {
                setEdges((current) => current.filter((_, other) => other !== selection.index));
                setSelection({ kind: "none" });
              }}
            />
          ) : null}
        </aside>
      )}
    </form>
  );
}

function Inspector({
  kicker,
  title,
  icon,
  lead,
  action,
  tabs,
  tab,
  onTab,
  onClose,
  footer,
  children,
}: {
  kicker: string;
  title: React.ReactNode;
  icon?: IconName;
  lead?: React.ReactNode;
  action?: React.ReactNode;
  tabs?: string[];
  tab?: string;
  onTab?: (tab: string) => void;
  onClose?: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {tabs ? (
        <div className="grid shrink-0 border-b border-line" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr)) auto` }}>
          {tabs.map((item) => (
            <button key={item} type="button" onClick={() => onTab?.(item)} className={`h-11 border-b-2 text-[13px] ${tab === item ? "border-ember font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>
              {item}
            </button>
          ))}
          {onClose ? (
            <button type="button" onClick={onClose} title="Close (Esc)" className="flex w-11 items-center justify-center text-muted hover:text-ink">
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {lead ??
            (icon ? (
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-ember/10 text-ember">
                <Icon name={icon} className="h-4 w-4" />
              </span>
            ) : null)}
          <div className="min-w-0">
            <p className="eyebrow">{kicker}</p>
            <h2 className="text-sm font-semibold [overflow-wrap:anywhere]">{title}</h2>
          </div>
        </div>
        {action}
        {!tabs && onClose ? (
          <button type="button" onClick={onClose} title="Close (Esc)" className="text-muted hover:text-ink">
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-auto p-4">{children}</div>
      {footer ? <div className="shrink-0 border-t border-line bg-surface p-3">{footer}</div> : null}
    </div>
  );
}

function ActionDropdown({
  operations,
  selected,
  disabled,
  onIntegration,
  onChange,
}: {
  operations: OperationChoice[];
  selected?: OperationChoice;
  disabled: boolean;
  onIntegration: (integrationId: string) => void;
  onChange: (operationId: string) => void;
}) {
  const [open, setOpen] = useState(!selected);
  return (
    <div className="grid gap-1.5">
      <button
        type="button"
        id="step-operation"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="field flex !h-10 items-center gap-2 text-left"
      >
        {selected ? (
          <>
            <MethodBadge method={selected.method} />
            <span className="min-w-0 flex-1 truncate">{selected.label || selected.summary || selected.path}</span>
          </>
        ) : (
          <span className="flex-1 text-muted">Choose an action</span>
        )}
        <Icon name="back" className={`h-3.5 w-3.5 text-muted transition-transform ${open ? "rotate-90" : "-rotate-90"}`} />
      </button>
      {open ? (
        <ActionSelect
          operations={operations}
          value={selected?.id ?? ""}
          integrationId={selected?.integrationId}
          onIntegration={onIntegration}
          onChange={(operationId) => {
            onChange(operationId);
            setOpen(false);
          }}
        />
      ) : selected ? (
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
          <span className="truncate font-mono">{selected.path}</span>
        </p>
      ) : null}
    </div>
  );
}

function CredentialStatus({ step, operation }: { step: StepDraft; operation?: OperationChoice }) {
  if (!operation) return null;
  const ok = Boolean(step.credentialId) || operation.hasSecret || operation.authType === "none";
  return (
    <span className="flex items-center gap-1.5">
      <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${ok ? "border-ok/40 text-ok" : "border-warn/50 text-warn"}`}>
        {operation.authType === "none" && !step.credentialId ? "no auth" : ok ? "saved" : "missing"}
      </span>
      <Link href={`/integrations/${operation.integrationId}`} target="_blank" title="Add or change credentials for this app" className="text-[13px] leading-none text-ember hover:text-ink">
        +
      </Link>
    </span>
  );
}

function AdvancedToggle({ open, onToggle, summary }: { open: boolean; onToggle: () => void; summary: string }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-1.5 border-t border-line pt-3 text-left text-[13px]">
      <Icon name="back" className={`h-3 w-3 text-muted transition-transform ${open ? "-rotate-90" : "rotate-180"}`} />
      <span className="font-medium">Advanced</span>
      {open ? null : <span className="ml-auto truncate pl-2 text-[11px] text-muted">{summary}</span>}
    </button>
  );
}

function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-5 left-4 hidden items-center gap-3 rounded-md border border-line bg-surface/90 px-2.5 py-1 font-mono text-[10.5px] text-muted backdrop-blur sm:flex">
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded bg-ok" />
        on success
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded bg-bad" />
        on fail
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded bg-muted" />
        either
      </span>
    </div>
  );
}

function ToolButton({ icon, label, disabled, onClick }: { icon: IconName; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-ghost btn-sm !h-9 !w-9 !p-0" title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} className="h-4 w-4" />
    </button>
  );
}

function RunStepDetail({ stepKey, step, onBack }: { stepKey: string; step?: DebugStep; onBack: () => void }) {
  return (
    <Inspector kicker="In this run" title={<span className="font-mono">{stepKey}</span>} icon="bug" onClose={onBack}>
      {!step ? (
        <p className="text-[13px] text-muted">This step didn&apos;t run.</p>
      ) : (
        <>
          <p className="flex items-center gap-2 text-[13px]">
            <StatusBadge status={step.status} />
            {step.durationMs != null ? <span className="font-mono text-xs text-muted">{step.durationMs}ms</span> : null}
          </p>
          {step.error ? <p className="notice notice-bad">{step.error}</p> : null}
          <div className="grid gap-1.5">
            <span className="label">Request</span>
            <pre className="max-h-48 overflow-auto rounded-md border border-line bg-sunken p-2 font-mono text-[11px] whitespace-pre-wrap">{JSON.stringify(step.request, null, 2) ?? "—"}</pre>
          </div>
          <div className="grid gap-1.5">
            <span className="label">Output</span>
            <pre className="max-h-80 overflow-auto rounded-md border border-line bg-sunken p-2 font-mono text-[11px] whitespace-pre-wrap">{step.output || "—"}</pre>
          </div>
        </>
      )}
    </Inspector>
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


// Which version triggers run, and what the saved draft changes since then. Kept to one short line
// so the toolbar fits beside an open step panel; the details are in the tooltip.
function PublishStatus({ publish, unsaved }: { publish: { version: number; publishedAt: string | null; publishedBy: string; changes: DraftChanges | null }; unsaved: boolean }) {
  if (publish.version === 0) {
    return (
      <span className="px-1 text-[11px] whitespace-nowrap text-muted" title="Until the first publish, triggers run whatever was saved last.">
        Not published
      </span>
    );
  }
  const changes = publish.changes;
  const parts = changes
    ? [
        changes.added.length ? `${changes.added.length} added` : null,
        changes.changed.length ? `${changes.changed.length} changed` : null,
        changes.removed.length ? `${changes.removed.length} removed` : null,
        changes.links ? `${changes.links} ${changes.links === 1 ? "link" : "links"}` : null,
      ].filter(Boolean)
    : [];
  const detail = changes ? [...changes.added.map((key) => `+ ${key}`), ...changes.changed.map((key) => `~ ${key}`), ...changes.removed.map((key) => `− ${key}`)].join("\n") : "";
  const summary = unsaved ? "Unsaved edits" : parts.length ? `Draft: ${parts.join(", ")}` : "Draft matches what's live";
  const pending = unsaved || parts.length > 0;
  return (
    <span
      className="flex items-center gap-1.5 px-1 text-[11px] whitespace-nowrap"
      title={`v${publish.version} published${publish.publishedBy ? ` by ${publish.publishedBy}` : ""}${publish.publishedAt ? `, ${publish.publishedAt}` : ""}\n${summary}${detail ? `\n\n${detail}` : ""}`}
    >
      <span className="font-medium text-ok">v{publish.version} live</span>
      {pending ? <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-label={summary} /> : null}
      <span className="hidden text-muted 2xl:inline">{summary}</span>
    </span>
  );
}

function readSample(text: string): unknown {
  try {
    return text.trim() ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}
