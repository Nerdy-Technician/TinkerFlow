import { edgeOutcomes, triggerTypes, type EdgeDraft, type EdgeOutcome, type FormField, type FormOptions, type TriggerType } from "./types";

export type PortableStep = {
  stepKey: string;
  kind?: string;
  app: string;
  operationId: string;
  config?: Record<string, unknown>;
  input: Record<string, unknown>;
  retries?: number;
  timeoutMs?: number;
  continueOnError?: boolean;
  paginate?: boolean;
  x?: number;
  y?: number;
};

export type PortableWorkflow = {
  name: string;
  triggerType: TriggerType;
  cron: string;
  folder?: string;
  tags?: string[];
  isTemplate?: boolean;
  maxConcurrent?: number;
  webhookResponse?: string;
  pollIntervalSeconds?: number;
  minutesSaved?: number;
  formFields?: FormField[];
  formOptions?: FormOptions;
  steps: PortableStep[];
  edges: EdgeDraft[];
};

export type OperationRef = { id: string; app: string; operationId: string };

export function readPortableFile(text: string): PortableWorkflow[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file is not JSON.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("A workflow export is a JSON object.");
  const record = raw as Record<string, unknown>;
  if (record.tinkerflow !== 1) throw new Error("This file is not a TinkerFlow workflow export.");
  const items = Array.isArray(record.workflows) ? record.workflows : [record.workflow ?? record];
  if (items.length === 0) throw new Error("The file has no workflows.");
  if (items.length > 100) throw new Error("Import up to 100 workflows at a time.");
  return items.map(readWorkflow);
}

export function packWorkflows(workflows: PortableWorkflow[]): string {
  return JSON.stringify({ tinkerflow: 1, workflows }, null, 2);
}

export function resolveSteps(steps: PortableStep[], catalog: OperationRef[]): { operationId: string | null; step: PortableStep }[] {
  return steps.map((step) => {
    if (step.kind && step.kind !== "action") return { operationId: null, step };
    const matches = catalog.filter((item) => item.app.toLowerCase() === step.app.toLowerCase() && item.operationId === step.operationId);
    if (matches.length === 0) throw new Error(`No action ${step.app} / ${step.operationId}. Install that app first.`);
    if (matches.length > 1) throw new Error(`${step.app} / ${step.operationId} matches more than one app. Rename one of them and export again.`);
    const match = matches[0];
    if (!match) throw new Error(`No action ${step.app} / ${step.operationId}.`);
    return { operationId: match.id, step };
  });
}

function readWorkflow(value: unknown): PortableWorkflow {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("A workflow in that file is not an object.");
  const record = value as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim().slice(0, 120) : "";
  if (!name) throw new Error("A workflow in that file has no name.");
  if (!triggerTypes.includes(record.triggerType as TriggerType)) throw new Error(`${name} has an unknown trigger.`);
  const triggerType = record.triggerType as TriggerType;
  const cron = typeof record.cron === "string" ? record.cron.trim() : "";
  if (triggerType === "cron" && !cron) throw new Error(`${name} is scheduled but has no cron expression.`);
  if (!Array.isArray(record.steps)) throw new Error(`${name} has no steps list.`);
  const steps = record.steps.map((step) => readStep(name, step));
  const keys = new Set(steps.map((step) => step.stepKey));
  if (keys.size !== steps.length) throw new Error(`${name} uses a step key twice.`);
  const edges = Array.isArray(record.edges) ? record.edges.map((edge) => readEdge(name, edge, keys)) : [];
  return {
    name,
    triggerType,
    cron,
    folder: typeof record.folder === "string" ? record.folder : "",
    tags: Array.isArray(record.tags) ? record.tags.filter((tag): tag is string => typeof tag === "string") : [],
    isTemplate: record.isTemplate === true,
    maxConcurrent: numberOrUndefined(record.maxConcurrent),
    webhookResponse: record.webhookResponse === "step" ? "step" : "immediate",
    pollIntervalSeconds: numberOrUndefined(record.pollIntervalSeconds),
    minutesSaved: numberOrUndefined(record.minutesSaved),
    steps,
    edges,
  };
}

function readStep(workflow: string, value: unknown): PortableStep {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${workflow} has a step that is not an object.`);
  const record = value as Record<string, unknown>;
  const stepKey = typeof record.stepKey === "string" ? record.stepKey.trim() : "";
  const app = typeof record.app === "string" ? record.app.trim() : "";
  const operationId = typeof record.operationId === "string" ? record.operationId.trim() : "";
  if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(stepKey)) throw new Error(`${workflow} has a step key that is not valid.`);
  const kind = typeof record.kind === "string" ? record.kind : "action";
  if (kind === "action" && (!app || !operationId)) throw new Error(`${workflow} / ${stepKey} is missing its app or action.`);
  const input = record.input;
  if (input !== undefined && (!input || typeof input !== "object" || Array.isArray(input))) throw new Error(`${workflow} / ${stepKey} input must be a JSON object.`);
  return {
    stepKey,
    kind,
    app,
    operationId,
    input: (input as Record<string, unknown>) ?? {},
    config: record.config && typeof record.config === "object" && !Array.isArray(record.config) ? (record.config as Record<string, unknown>) : {},
    retries: numberOrUndefined(record.retries),
    timeoutMs: numberOrUndefined(record.timeoutMs),
    continueOnError: record.continueOnError === true,
    paginate: record.paginate === true,
    x: numberOrUndefined(record.x),
    y: numberOrUndefined(record.y),
  };
}

function readEdge(workflow: string, value: unknown, keys: Set<string>): EdgeDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${workflow} has a link that is not an object.`);
  const record = value as Record<string, unknown>;
  const from = typeof record.from === "string" ? record.from.trim() : "";
  const to = typeof record.to === "string" ? record.to.trim() : "";
  const on = record.on as EdgeOutcome;
  if ((from !== "trigger" && !keys.has(from)) || !keys.has(to) || !edgeOutcomes.includes(on)) {
    throw new Error(`${workflow} has a link that does not match its steps.`);
  }
  const condition = record.condition;
  const port = typeof record.port === "string" ? record.port : "";
  return { from, to, on, port, condition: condition && typeof condition === "object" ? (condition as EdgeDraft["condition"]) : null };
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
