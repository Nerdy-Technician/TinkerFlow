import type { WorkflowInput, WorkflowOutput } from "./io";
import type { Condition } from "../runner/condition";

export const triggerTypes = ["manual", "webhook", "cron", "form", "error", "poll", "imap"] as const;
export type TriggerType = (typeof triggerTypes)[number];

export const stepKinds = ["action", "http", "code", "set", "filter", "map", "merge", "join", "loop", "switch", "wait", "stop", "workflow", "email", "ssh", "sql", "ai", "respond", "approval", "notify", "store", "agent"] as const;
export type StepKind = (typeof stepKinds)[number];

export const formFieldTypes = ["text", "email", "number", "textarea", "select", "multiselect", "radio", "checkbox", "date", "file", "password", "hidden", "user", "tenant", "heading", "url", "tel", "time", "datetime", "rating"] as const;
export type FormFieldType = (typeof formFieldTypes)[number];

export const showWhenOps = ["equals", "not_equals", "contains", "one_of", "empty", "not_empty"] as const;
export type ShowWhenOp = (typeof showWhenOps)[number];

export type FormFieldRules = {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
};

export type FormField = {
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  help?: string;
  defaultValue?: string;
  prefill?: "value" | "query" | "tenant";
  validate?: FormFieldRules;
  showWhen?: { field: string; equals: string; op?: ShowWhenOp };
  options?: string;
  operationId?: string;
  optionsWorkflowId?: string;
  itemsPath?: string;
  labelPath?: string;
  valuePath?: string;
};

export const formAccessModes = ["public", "signed_in", "tenant"] as const;
export type FormAccess = (typeof formAccessModes)[number];

export type FormOptions = {
  title?: string;
  intro?: string;
  submit?: string;
  success?: string;
  access?: FormAccess;
  wait?: boolean;
};

export const edgeOutcomes = ["success", "failure", "always"] as const;
export type EdgeOutcome = (typeof edgeOutcomes)[number];

export type StepDraft = {
  stepKey: string;
  keyManual?: boolean;
  kind: StepKind;
  operationId: string;
  credentialId: string;
  config: string;
  inputTemplate: string;
  retries?: number;
  timeoutMs?: number;
  continueOnError?: boolean;
  paginate?: boolean;
  pageStyle?: "link" | "page" | "offset" | "cursor";
  pageLimit?: number;
  pageSize?: number;
  pageParam?: string;
  pinned?: string;
  workerLabel?: string;
  x?: number;
  y?: number;
};

export type EdgeDraft = {
  from: string;
  to: string;
  on: EdgeOutcome;
  port?: string;
  condition?: Condition | null;
};

export type WorkflowDraft = {
  id?: string;
  name: string;
  triggerType: TriggerType;
  cron: string;
  formFields: FormField[];
  formOptions?: FormOptions;
  folder?: string;
  tags?: string[];
  isTemplate?: boolean;
  maxConcurrent?: number;
  webhookResponse?: "immediate" | "step";
  pollIntervalSeconds?: number;
  pollOperationId?: string;
  imapCredentialId?: string;
  tenantMode?: "none" | "one" | "each";
  tenantId?: string;
  workerLabel?: string;
  webhookVerify?: "path" | "header" | "hmac";
  webhookHeader?: string;
  errorWorkflowId?: string;
  minutesSaved?: number;
  retryAttempts?: number;
  retryDelaySeconds?: number;
  inputs?: WorkflowInput[];
  outputs?: WorkflowOutput[];
  steps: StepDraft[];
  edges: EdgeDraft[];
};

export type OperationChoice = {
  id: string;
  integrationId: string;
  integrationName: string;
  iconSrc: string | null;
  operationId: string;
  method: string;
  path: string;
  summary: string;
  label: string;
  description: string;
  featured: boolean;
  authType: string;
  hasSecret: boolean;
  tags: string[];
  hidden?: boolean;
  parameters: unknown;
  requestBodySchema: unknown;
};
