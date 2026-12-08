"use server";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { integrations, operations } from "../db/schema";
import { BadAnswerError, DescribeAnswer, describeInBatches, describePrompt, describeSystem } from "../packs/describe";
import { getSettings } from "../settings/store";

const DEFAULT_MODEL = "claude-opus-5-5";
// Models that take output_config.effort and the server-side refusal fallback.
const currentModels = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-sonnet-5-5"]);

function back(id: string, kind: "notice" | "error", message: string): never {
  redirect(`/integrations/${id}?${kind}=${encodeURIComponent(message)}`);
}

// Names and describes an app's unlabelled actions so they read well in the editor.
export async function describeActions(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) back(id, "error", "Set ANTHROPIC_API_KEY on the web process to name actions with AI.");
  const db = getDb();
  const [integration] = await db.select({ name: integrations.name }).from(integrations).where(eq(integrations.id, id));
  if (!integration) redirect("/integrations");
  const pending = await db
    .select({ id: operations.id, operationId: operations.operationId, method: operations.method, path: operations.path, summary: operations.summary, parameters: operations.parameters })
    .from(operations)
    .where(and(eq(operations.integrationId, id), eq(operations.label, ""), eq(operations.hidden, false)));
  if (pending.length === 0) back(id, "notice", "Every visible action already has a name.");

  const settings = await getSettings();
  const model = settings.aiModel || process.env.AI_MODEL || DEFAULT_MODEL;
  const current = currentModels.has(model);
  const client = new Anthropic();
  let result = { named: 0, skipped: 0, refused: 0 };
  try {
    result = await describeInBatches(
      pending,
      async (batch) => {
        try {
          const response = await client.beta.messages.parse({
            model,
            max_tokens: 16000,
            system: describeSystem,
            messages: [{ role: "user", content: describePrompt(integration.name, batch) }],
            output_config: { format: betaZodOutputFormat(DescribeAnswer), ...(current ? { effort: "low" as const } : {}) },
            ...(current ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
          });
          return { refused: response.stop_reason === "refusal", answer: response.parsed_output ?? null };
        } catch (error) {
          // The SDK throws a plain AnthropicError when the answer isn't valid JSON for the schema.
          if (error instanceof Anthropic.AnthropicError && !(error instanceof Anthropic.APIError)) throw new BadAnswerError(error.message);
          throw error;
        }
      },
      async (operationId, curation) => {
        await db.update(operations).set(curation).where(and(eq(operations.id, operationId), eq(operations.label, "")));
      },
    );
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) back(id, "error", "The Anthropic API key was refused.");
    if (error instanceof Anthropic.RateLimitError) back(id, "error", "Rate limited. Try again in a minute; actions already named are kept.");
    if (error instanceof Anthropic.APIError) back(id, "error", `The AI call failed (HTTP ${error.status}). Actions already named are kept.`);
    throw error;
  }
  const { named, skipped, refused } = result;
  await recordAudit(actor.email, "app.actions_described", id, { named, skipped, refused, model });
  revalidatePath(`/integrations/${id}`);
  const left = pending.length - named;
  back(id, "notice", `Named ${named} action${named === 1 ? "" : "s"}.${left > 0 ? ` ${left} left; run it again for more.` : ""}${refused > 0 ? ` ${refused} were declined by the model.` : ""}`);
}
