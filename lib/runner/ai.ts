import Anthropic from "@anthropic-ai/sdk";

export const DEFAULT_AI_MODEL = "claude-opus-5-5";
// Models that take the server-side refusal fallback.
const fallbackModels = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-sonnet-5-5"]);

export type AiRequest = {
  provider?: "anthropic" | "openai";
  apiKey: string;
  model: string;
  prompt: string;
  system?: string;
  // A JSON schema the answer must match. The step's output is then the parsed object.
  schema?: Record<string, unknown> | null;
  // For an OpenAI-compatible endpoint such as LocalAI, Ollama or OpenAI itself.
  baseUrl?: string;
  fetchImpl?: typeof fetch;
};

export type AiAnswer = { text: string; json?: unknown; model: string };

export async function completeAi(input: AiRequest): Promise<AiAnswer> {
  if (!input.prompt.trim()) throw new Error("Write a prompt.");
  const prompt = input.prompt.slice(0, 100_000);
  const answer = input.provider === "openai" ? await completeOpenAi({ ...input, prompt }) : await completeAnthropic({ ...input, prompt });
  if (!input.schema) return answer;
  try {
    return { ...answer, json: JSON.parse(answer.text) };
  } catch {
    throw new Error("The model's answer wasn't valid JSON for the schema.");
  }
}

async function completeAnthropic(input: AiRequest): Promise<AiAnswer> {
  if (!input.apiKey) throw new Error("Set ANTHROPIC_API_KEY on the worker, or save an AI API key credential.");
  const model = input.model || DEFAULT_AI_MODEL;
  const client = new Anthropic({ apiKey: input.apiKey, fetch: input.fetchImpl, timeout: 120_000, maxRetries: 2 });
  const fallback = fallbackModels.has(model);
  let response;
  try {
    response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      ...(input.system?.trim() ? { system: input.system } : {}),
      messages: [{ role: "user", content: input.prompt }],
      ...(input.schema ? { output_config: { format: { type: "json_schema" as const, schema: input.schema } } } : {}),
      ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new Error("The Anthropic API key was refused.");
    if (error instanceof Anthropic.RateLimitError) throw new Error("The model is rate limited. Retry the step in a minute.");
    if (error instanceof Anthropic.BadRequestError) throw new Error(`The model rejected the request: ${error.message}`);
    if (error instanceof Anthropic.APIError) throw new Error(`The AI call failed (HTTP ${error.status}).`);
    throw error;
  }
  if (response.stop_reason === "refusal") {
    throw new Error(`The model declined this request${response.stop_details?.category ? ` (${response.stop_details.category})` : ""}.`);
  }
  if (response.stop_reason === "max_tokens") throw new Error("The answer was cut off at the length limit. Ask for something shorter.");
  const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  return { text, model: response.model };
}

async function completeOpenAi(input: AiRequest): Promise<AiAnswer> {
  const base = (input.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
  if (!input.model) throw new Error("Name the model to use at this endpoint.");
  const messages = [...(input.system?.trim() ? [{ role: "system", content: input.system }] : []), { role: "user", content: input.prompt }];
  const response = await (input.fetchImpl ?? fetch)(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(input.apiKey ? { authorization: `Bearer ${input.apiKey}` } : {}) },
    body: JSON.stringify({
      model: input.model,
      messages,
      ...(input.schema ? { response_format: { type: "json_schema", json_schema: { name: "output", schema: input.schema, strict: true } } } : {}),
    }),
    signal: AbortSignal.timeout(120_000),
    // A redirect must not carry the Authorization header to another host.
    redirect: "manual",
  });
  if (response.status >= 300 && response.status < 400) throw new Error("The model endpoint tried to redirect. Use its final address.");
  const body = (await response.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[]; model?: string; error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message ?? `The model endpoint answered HTTP ${response.status}.`);
  return { text: body.choices?.[0]?.message?.content ?? "", model: body.model ?? input.model };
}
