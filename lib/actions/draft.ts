"use server";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { acceptDraft, DraftAnswer, draftPrompt, draftSystem, type DraftAction } from "../ai/draft";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { integrations, operations } from "../db/schema";
import { DEFAULT_AI_MODEL } from "../runner/ai";
import { getSettings } from "../settings/store";
import { insertPortableWorkflow } from "../workflows/insert";

// Models that take the server-side refusal fallback.
const fallbackModels = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-sonnet-5-5"]);
const ACTION_LIMIT = 600;

function back(message: string, description = ""): never {
  redirect(`/workflows/draft?error=${encodeURIComponent(message)}${description ? `&d=${encodeURIComponent(description.slice(0, 1500))}` : ""}`);
}

// Drafts a workflow from a description and opens it in the editor, unpublished, for review.
export async function draftWorkflow(formData: FormData) {
  const actor = await requireRole("editor");
  const description = String(formData.get("description") ?? "").trim();
  if (description.length < 10) back("Describe the workflow in a sentence or two.", description);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) back("Set ANTHROPIC_API_KEY on the web process to draft workflows with AI.", description);

  const db = getDb();
  const rows = await db
    .select({ id: operations.id, app: integrations.name, operationId: operations.operationId, method: operations.method, path: operations.path, label: operations.label, summary: operations.summary, featured: operations.featured })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .where(eq(operations.hidden, false))
    .orderBy(asc(integrations.name), asc(operations.path));
  // Featured actions first, so a large app doesn't crowd out the rest when the list is capped.
  const ordered = [...rows.filter((row) => row.featured), ...rows.filter((row) => !row.featured)].slice(0, ACTION_LIMIT);
  const actions: DraftAction[] = ordered.map((row, index) => ({ ref: `a${index + 1}`, id: row.id, app: row.app, operationId: row.operationId, method: row.method.toUpperCase(), path: row.path, label: row.label || row.summary || row.operationId }));

  const settings = await getSettings();
  const model = settings.aiModel || process.env.AI_MODEL || DEFAULT_AI_MODEL;
  const client = new Anthropic();
  let answer: DraftAnswer | null = null;
  try {
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 16000,
      system: draftSystem,
      messages: [{ role: "user", content: draftPrompt(description, actions) }],
      output_config: { format: betaZodOutputFormat(DraftAnswer) },
      ...(fallbackModels.has(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });
    if (response.stop_reason === "refusal") back("The model declined to draft that workflow.", description);
    if (response.stop_reason === "max_tokens") back("The draft came out too long. Describe a smaller workflow.", description);
    answer = response.parsed_output ?? null;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) back("The Anthropic API key was refused.", description);
    if (error instanceof Anthropic.RateLimitError) back("Rate limited. Try again in a minute.", description);
    if (error instanceof Anthropic.APIError) back(`The AI call failed (HTTP ${error.status}).`, description);
    // The SDK throws a plain AnthropicError when the answer doesn't match the schema.
    if (error instanceof Anthropic.AnthropicError) back("The draft didn't come back in the expected shape. Try again.", description);
    throw error;
  }
  if (!answer) back("The draft came back empty. Try again.", description);

  let id = "";
  let notes = "";
  try {
    const accepted = acceptDraft(answer, actions);
    notes = accepted.notes;
    id = await db.transaction(async (tx) =>
      insertPortableWorkflow(
        tx,
        accepted.workflow,
        actions.map((action) => ({ id: action.id, app: action.app, operationId: action.operationId })),
        { folder: "Drafts", tags: ["ai-draft"] },
      ),
    );
  } catch (error) {
    back(error instanceof Error ? error.message : "The draft couldn't be saved.", description);
  }
  await recordAudit(actor.email, "workflow.drafted", answer.name, { id, model });
  redirect(`/workflows/${id}?drafted=1${notes ? `&notes=${encodeURIComponent(notes)}` : ""}`);
}
