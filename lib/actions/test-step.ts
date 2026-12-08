"use server";

import { eq } from "drizzle-orm";
import { requireRole } from "../auth/session";
import { openSecret, toRunAuth, type AuthConfig } from "../credentials/store";
import { getDb } from "../db/client";
import { credentials, integrations, operations } from "../db/schema";
import { executeRun } from "../runner/execute";
import type { StepDraft } from "../workflows/types";

export async function testStep(input: { step: StepDraft; triggerBody: string; pins: Record<string, unknown> }) {
  await requireRole("operator");
  let trigger: unknown = {};
  if (input.triggerBody.trim()) {
    try {
      trigger = JSON.parse(input.triggerBody);
    } catch {
      return { ok: false, output: null, error: "Sample trigger is not JSON." };
    }
  }
  const step = input.step;
  const kind = step.kind || "action";
  let method = "";
  let path = "";
  let integration = null;
  if (kind === "action") {
    const [row] = await getDb()
      .select({
        method: operations.method,
        path: operations.path,
        integrationId: integrations.id,
        baseUrl: integrations.baseUrl,
        allowPrivateNetwork: integrations.allowPrivateNetwork,
        authType: integrations.authType,
        authConfig: integrations.authConfig,
        secretCiphertext: integrations.secretCiphertext,
      })
      .from(operations)
      .innerJoin(integrations, eq(operations.integrationId, integrations.id))
      .where(eq(operations.id, step.operationId));
    if (!row?.baseUrl) return { ok: false, output: null, error: "Choose an action that has a server." };
    method = row.method;
    path = row.path;
    let authType = row.authType;
    let authConfig = (row.authConfig ?? {}) as AuthConfig;
    let secret = openSecret(row.secretCiphertext);
    if (step.credentialId) {
      const [credential] = await getDb().select().from(credentials).where(eq(credentials.id, step.credentialId));
      if (credential) {
        authType = credential.authType;
        authConfig = (credential.authConfig ?? {}) as AuthConfig;
        secret = openSecret(credential.secretCiphertext);
      }
    }
    integration = {
      id: row.integrationId,
      baseUrl: row.baseUrl,
      allowPrivateNetwork: row.allowPrivateNetwork,
      auth: toRunAuth(authType, authConfig, secret),
    };
  }
  let config: Record<string, unknown> = {};
  let inputTemplate: unknown = {};
  try {
    config = step.config?.trim() ? (JSON.parse(step.config) as Record<string, unknown>) : {};
    inputTemplate = step.inputTemplate.trim() ? JSON.parse(step.inputTemplate) : {};
  } catch {
    return { ok: false, output: null, error: "Step settings are not JSON." };
  }
  const result = await executeRun({
    trigger: { body: trigger },
    fetch,
    seed: Object.fromEntries(Object.entries(input.pins).map(([key, json]) => [key, { json }])),
    steps: [{ key: step.stepKey || "step", kind, method, path, inputTemplate, config, integration, retries: 0, timeoutMs: step.timeoutMs }],
  });
  const done = result.steps[0];
  return { ok: result.status === "succeeded", output: done?.json ?? null, error: result.error };
}
