export async function completeAi(input: { apiKey: string; model: string; prompt: string; fetchImpl?: typeof fetch }): Promise<string> {
  if (!input.apiKey) throw new Error("Set ANTHROPIC_API_KEY on the worker, or save an API key credential.");
  if (!input.prompt.trim()) throw new Error("Write a prompt.");
  const response = await (input.fetchImpl ?? fetch)("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": input.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: input.model || "claude-haiku-4-5",
      max_tokens: 1024,
      messages: [{ role: "user", content: input.prompt.slice(0, 20_000) }],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await response.json()) as { content?: { text?: string }[]; error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message ?? `The model answered HTTP ${response.status}.`);
  return body.content?.map((part) => part.text ?? "").join("") ?? "";
}
