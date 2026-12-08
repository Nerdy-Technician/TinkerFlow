import { z } from "zod";

export const DescribeAnswer = z.object({
  actions: z.array(z.object({ id: z.string(), label: z.string(), description: z.string() })),
});
export type DescribeAnswer = z.infer<typeof DescribeAnswer>;

export type DescribeInput = { id: string; operationId: string; method: string; path: string; summary: string; parameters: unknown };

export const describeSystem =
  "You name API operations for a workflow builder. For each operation, write a label of at most five words that starts with a verb and uses sentence case (List series, Run a command, Delete a tag), and a description of one plain sentence, at most twenty words, saying what it does or returns. Use the path, method, summary and parameter names. Answer for every id you are given, and only those ids.";

export function describePrompt(appName: string, operations: DescribeInput[]): string {
  const lines = operations.map((operation) => {
    const names = Array.isArray(operation.parameters)
      ? operation.parameters.map((parameter) => (parameter && typeof parameter === "object" ? String((parameter as { name?: unknown }).name ?? "") : "")).filter(Boolean)
      : [];
    return [operation.id, `${operation.method} ${operation.path}`, operation.summary, names.length > 0 ? `params: ${names.join(", ")}` : ""].filter(Boolean).join(" | ");
  });
  return `App: ${appName}\n\nOperations (id | method path | summary | params):\n${lines.join("\n")}`;
}

// Only answers for ids we asked about count, and labels stay short enough for the palette.
export function acceptDescriptions(answer: DescribeAnswer | null, ids: string[]): { labels: Record<string, { label: string; description: string }>; skipped: number } {
  const known = new Set(ids);
  const labels: Record<string, { label: string; description: string }> = {};
  let skipped = 0;
  for (const action of answer?.actions ?? []) {
    const label = action.label.trim().slice(0, 60);
    if (!known.has(action.id) || !label) {
      skipped += 1;
      continue;
    }
    labels[action.id] = { label, description: action.description.trim().slice(0, 240) };
  }
  return { labels, skipped };
}

export const BATCH_SIZE = 50;
export const MAX_DESCRIBED = 200;

export function batches<T>(items: T[]): T[][] {
  const capped = items.slice(0, MAX_DESCRIBED);
  const out: T[][] = [];
  for (let index = 0; index < capped.length; index += BATCH_SIZE) out.push(capped.slice(index, index + BATCH_SIZE));
  return out;
}

// The model's answer for one batch couldn't be read (truncated, or not the agreed shape).
export class BadAnswerError extends Error {}

type BatchAnswer = { refused: boolean; answer: DescribeAnswer | null };

// One unreadable batch is skipped; the batches before and after it still count.
export async function describeInBatches(
  pending: DescribeInput[],
  ask: (batch: DescribeInput[]) => Promise<BatchAnswer>,
  save: (id: string, curation: { label: string; description: string }) => Promise<void>,
): Promise<{ named: number; skipped: number; refused: number }> {
  let named = 0;
  let skipped = 0;
  let refused = 0;
  for (const batch of batches(pending)) {
    let reply: BatchAnswer;
    try {
      reply = await ask(batch);
    } catch (error) {
      if (!(error instanceof BadAnswerError)) throw error;
      skipped += batch.length;
      continue;
    }
    if (reply.refused) {
      refused += batch.length;
      continue;
    }
    const accepted = acceptDescriptions(reply.answer, batch.map((operation) => operation.id));
    for (const [id, curation] of Object.entries(accepted.labels)) {
      await save(id, curation);
      named += 1;
    }
    skipped += batch.length - Object.keys(accepted.labels).length;
  }
  return { named, skipped, refused };
}
