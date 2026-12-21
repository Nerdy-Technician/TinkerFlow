import { describe, expect, it } from "vitest";
import { completeAi } from "./ai";

// Answers like the Messages API, and records what was sent.
function anthropicReply(content: string, stop: string = "end_turn", extra: Record<string, unknown> = {}) {
  const sent: Record<string, unknown>[] = [];
  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(
      JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [{ type: "text", text: content }], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, ...extra }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as unknown as typeof fetch;
  return { fetchImpl, sent };
}

describe("AI step", () => {
  it("asks for JSON matching the schema and parses it", async () => {
    const { fetchImpl, sent } = anthropicReply('{"category":"billing","urgent":true}');
    const schema = { type: "object", properties: { category: { type: "string" }, urgent: { type: "boolean" } }, required: ["category", "urgent"], additionalProperties: false };
    const answer = await completeAi({ apiKey: "k", model: "", prompt: "Classify this ticket", system: "You triage tickets.", schema, fetchImpl });
    expect(answer.json).toEqual({ category: "billing", urgent: true });
    expect(sent[0]).toMatchObject({ model: "claude-opus-5-5", system: "You triage tickets.", output_config: { format: { type: "json_schema", schema } }, fallbacks: "default" });
  });

  it("returns plain text without a schema", async () => {
    const { fetchImpl, sent } = anthropicReply("Hello");
    const answer = await completeAi({ apiKey: "k", model: "claude-haiku-5-5", prompt: "Say hi", fetchImpl });
    expect(answer.text).toBe("Hello");
    expect(sent[0]?.output_config).toBeUndefined();
    expect(sent[0]?.fallbacks).toBeUndefined();
  });

  it("fails the step when the model declines", async () => {
    const { fetchImpl } = anthropicReply("", "refusal", { stop_details: { type: "refusal", category: "cyber", explanation: "" } });
    await expect(completeAi({ apiKey: "k", model: "", prompt: "x", fetchImpl })).rejects.toThrow("The model declined this request (cyber).");
  });

  it("needs a key for Anthropic", async () => {
    await expect(completeAi({ apiKey: "", model: "", prompt: "x" })).rejects.toThrow("ANTHROPIC_API_KEY");
  });

  it("calls an OpenAI-compatible endpoint with a JSON schema", async () => {
    let url = "";
    let body: Record<string, unknown> = {};
    const fetchImpl = (async (target: string, init?: RequestInit) => {
      url = target;
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ model: "llama3", choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const answer = await completeAi({ provider: "openai", baseUrl: "http://localai.lan:8080/v1/", apiKey: "", model: "llama3", prompt: "x", schema: { type: "object" }, fetchImpl });
    expect(url).toBe("http://localai.lan:8080/v1/chat/completions");
    expect(body.response_format).toMatchObject({ type: "json_schema" });
    expect(answer.json).toEqual({ ok: true });
  });
});
