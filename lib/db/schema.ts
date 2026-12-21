import { boolean, customType, integer, jsonb, pgTable, primaryKey, real, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  passwordHash: text("password_hash"),
  role: text("role").notNull().default("editor"),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  authSource: text("auth_source").notNull().default("local"),
  totpSecretCiphertext: text("totp_secret_ciphertext"),
  totpEnabledAt: timestamp("totp_enabled_at", { withTimezone: true }),
  recoveryCodes: jsonb("recovery_codes").$type<string[]>().notNull().default([]),
  avatarUrl: text("avatar_url"),
  avatarMime: text("avatar_mime"),
  avatarBytes: bytea("avatar_bytes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const instanceSettings = pgTable("instance_settings", {
  id: integer("id").primaryKey().default(1),
  values: jsonb("values").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const variables = pgTable("variables", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  description: text("description").notNull().default(""),
  secret: boolean("secret").notNull().default(false),
  value: text("value"),
  valueCiphertext: text("value_ciphertext"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditEvents = pgTable("audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull().default(""),
  detail: jsonb("detail").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workerHeartbeats = pgTable("worker_heartbeats", {
  id: text("id").primaryKey(),
  hostname: text("hostname").notNull().default(""),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  runsProcessed: integer("runs_processed").notNull().default(0),
  labels: text("labels").notNull().default(""),
});

export const integrations = pgTable("integrations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  baseUrl: text("base_url").notNull().default(""),
  allowPrivateNetwork: boolean("allow_private_network").notNull().default(false),
  rawSpec: jsonb("raw_spec").notNull(),
  authType: text("auth_type").notNull().default("none"),
  authConfig: jsonb("auth_config").notNull().default({}),
  secretCiphertext: text("secret_ciphertext"),
  iconUrl: text("icon_url"),
  iconMime: text("icon_mime"),
  iconBytes: bytea("icon_bytes"),
  catalogSlug: text("catalog_slug"),
  specSourceUrl: text("spec_source_url"),
  ratePerSecond: integer("rate_per_second").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const operations = pgTable("operations", {
  id: uuid("id").primaryKey().defaultRandom(),
  integrationId: uuid("integration_id")
    .notNull()
    .references(() => integrations.id, { onDelete: "cascade" }),
  operationId: text("operation_id").notNull(),
  method: text("method").notNull(),
  path: text("path").notNull(),
  summary: text("summary").notNull().default(""),
  parameters: jsonb("parameters").notNull().default([]),
  requestBodySchema: jsonb("request_body_schema"),
  hidden: boolean("hidden").notNull().default(false),
  label: text("label").notNull().default(""),
  description: text("description").notNull().default(""),
  featured: boolean("featured").notNull().default(false),
});

export const workflows = pgTable("workflows", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  triggerType: text("trigger_type").notNull().default("manual"),
  cron: text("cron"),
  webhookToken: text("webhook_token").notNull().unique(),
  formFields: jsonb("form_fields").notNull().default([]),
  formOptions: jsonb("form_options").notNull().default({}),
  folder: text("folder").notNull().default(""),
  tags: jsonb("tags").notNull().default([]),
  isTemplate: boolean("is_template").notNull().default(false),
  maxConcurrent: integer("max_concurrent").notNull().default(0),
  webhookResponse: text("webhook_response").notNull().default("immediate"),
  pollIntervalSeconds: integer("poll_interval_seconds").notNull().default(300),
  pollOperationId: uuid("poll_operation_id"),
  pollCursor: text("poll_cursor"),
  imapCredentialId: uuid("imap_credential_id"),
  tenantMode: text("tenant_mode").notNull().default("none"),
  tenantId: uuid("tenant_id"),
  workerLabel: text("worker_label").notNull().default(""),
  webhookVerify: text("webhook_verify").notNull().default("path"),
  webhookHeader: text("webhook_header").notNull().default(""),
  errorWorkflowId: uuid("error_workflow_id"),
  minutesSaved: integer("minutes_saved").notNull().default(0),
  retryAttempts: integer("retry_attempts").notNull().default(0),
  retryDelaySeconds: integer("retry_delay_seconds").notNull().default(60),
  publishedVersion: integer("published_version").notNull().default(0),
  publishedSteps: jsonb("published_steps"),
  publishedEdges: jsonb("published_edges"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  publishedBy: text("published_by").notNull().default(""),
  inputs: jsonb("inputs").notNull().default([]),
  outputs: jsonb("outputs").notNull().default([]),
  lastFiredAt: timestamp("last_fired_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workflowSteps = pgTable("workflow_steps", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  stepKey: text("step_key").notNull(),
  operationId: uuid("operation_id").references(() => operations.id, { onDelete: "restrict" }),
  kind: text("kind").notNull().default("action"),
  config: jsonb("config").notNull().default({}),
  credentialId: uuid("credential_id"),
  inputTemplate: jsonb("input_template").notNull().default({}),
  retries: integer("retries").notNull().default(0),
  timeoutMs: integer("timeout_ms").notNull().default(30000),
  continueOnError: boolean("continue_on_error").notNull().default(false),
  paginate: boolean("paginate").notNull().default(false),
  pageStyle: text("page_style").notNull().default("link"),
  pageLimit: integer("page_limit").notNull().default(10),
  pageSize: integer("page_size").notNull().default(100),
  pageParam: text("page_param").notNull().default(""),
  keyManual: boolean("key_manual").notNull().default(false),
  workerLabel: text("worker_label").notNull().default(""),
  pinned: jsonb("pinned"),
  posX: real("pos_x"),
  posY: real("pos_y"),
});

export const workflowEdges = pgTable("workflow_edges", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  fromKey: text("from_key").notNull(),
  toKey: text("to_key").notNull(),
  onStatus: text("on_status").notNull().default("success"),
  port: text("port").notNull().default(""),
  condition: jsonb("condition"),
});

export const workflowVersions = pgTable("workflow_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  number: integer("number").notNull().default(0),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workflowTests = pgTable("workflow_tests", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  triggerPayload: jsonb("trigger_payload").notNull().default({}),
  // Every step's output in the saved run; steps that reach outside replay from these.
  recorded: jsonb("recorded").notNull().default({}),
  // The tenant whose run this came from; its outputs may hold that customer's data.
  tenantId: uuid("tenant_id"),
  expectedStatus: text("expected_status").notNull().default("succeeded"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  lastPassed: boolean("last_passed"),
  lastResult: jsonb("last_result"),
});

export const alertRoutes = pgTable("alert_routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  position: integer("position").notNull().default(0),
  name: text("name").notNull(),
  // An expression read from the alert, such as {{trigger.body.severity}}, compared with value.
  field: text("field").notNull().default(""),
  op: text("op").notNull().default("equals"),
  value: text("value").notNull().default(""),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  // Where the alert names the customer, matched against tenant slugs and names.
  tenantField: text("tenant_field").notNull().default(""),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const alertEvents = pgTable("alert_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  source: text("source").notNull().default(""),
  payload: jsonb("payload").notNull().default({}),
  routeId: uuid("route_id"),
  routeName: text("route_name").notNull().default(""),
  tenantId: uuid("tenant_id"),
  runIds: jsonb("run_ids").notNull().default([]),
  note: text("note").notNull().default(""),
});

export const credentials = pgTable("credentials", {
  id: uuid("id").primaryKey().defaultRandom(),
  integrationId: uuid("integration_id").references(() => integrations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  authType: text("auth_type").notNull().default("none"),
  authConfig: jsonb("auth_config").notNull().default({}),
  secretCiphertext: text("secret_ciphertext"),
  tenantId: uuid("tenant_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const runs = pgTable("runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  triggerPayload: jsonb("trigger_payload").notNull().default({}),
  error: text("error"),
  responseStatus: integer("response_status"),
  responseBody: text("response_body"),
  source: text("source").notNull().default(""),
  startedBy: text("started_by").notNull().default(""),
  tenantId: uuid("tenant_id"),
  startStep: text("start_step"),
  seed: jsonb("seed"),
  minutesSaved: integer("minutes_saved").notNull().default(0),
  cancelRequestedAt: timestamp("cancel_requested_at", { withTimezone: true }),
  cancelledBy: text("cancelled_by").notNull().default(""),
  attempt: integer("attempt").notNull().default(1),
  runAfter: timestamp("run_after", { withTimezone: true }),
  deadLetterAt: timestamp("dead_letter_at", { withTimezone: true }),
  useDraft: boolean("use_draft").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const runSteps = pgTable("run_steps", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id, { onDelete: "cascade" }),
  stepKey: text("step_key").notNull(),
  position: integer("position").notNull(),
  status: text("status").notNull(),
  requestRedacted: jsonb("request_redacted"),
  responseStatus: integer("response_status"),
  responseBody: text("response_body"),
  error: text("error"),
  durationMs: integer("duration_ms"),
  output: jsonb("output"),
});

export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  parentId: uuid("parent_id"),
  reportSchedule: text("report_schedule").notNull().default("off"),
  reportRecipients: text("report_recipients").notNull().default(""),
  reportLastSentAt: timestamp("report_last_sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const dataRecords = pgTable("data_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  value: jsonb("value").notNull().default(null),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tenantVariables = pgTable("tenant_variables", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  secret: boolean("secret").notNull().default(false),
  value: text("value"),
  valueCiphertext: text("value_ciphertext"),
}, (table) => [unique("tenant_variables_name").on(table.tenantId, table.name)]);

export const tenantMembers = pgTable("tenant_members", {
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.tenantId, table.userId] })]);

export const apiTokens = pgTable("api_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  scope: text("scope").notNull().default("admin"),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const portals = pgTable("portals", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  intro: text("intro").notNull().default(""),
  token: text("token").notNull().unique(),
  access: text("access").notNull().default("public"),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  accent: text("accent").notNull().default(""),
  formIds: jsonb("form_ids").notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const approvals = pgTable("approvals", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id, { onDelete: "cascade" }),
  stepKey: text("step_key").notNull(),
  token: text("token").notNull().unique(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decidedBy: text("decided_by").notNull().default(""),
  payload: jsonb("payload"),
});

export const rateLimits = pgTable("rate_limits", {
  bucket: text("bucket").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  hits: integer("hits").notNull(),
});
