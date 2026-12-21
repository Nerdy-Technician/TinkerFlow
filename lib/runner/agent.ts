import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_AI_MODEL } from "./ai";

// An agent step: Claude works toward a goal using installed app actions as tools. Reads run
// straight away; anything that changes something is collected as a proposal, the step waits for
// a person to approve, and only then are exactly those calls made.

export type AgentTool = { ref: string; name: string; label: string; method: string; path: string; parameters: string[] };
export type ProposedCall = { ref: string; label: string; method: string; path: string; input: Record<string, unknown>; reason: string };
export type AgentResult = { summary: string; proposed: ProposedCall[]; calls: { label: string; input: unknown; ok: boolean }[]; turns: number };

const fallbackModels = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-sonnet-5-5"]);

export const agentSystem = `You are an automation agent inside TinkerFlow, an IT workflow tool. Work toward the goal using the tools, which are actions on the user's own systems.

Tools that read (GET) run immediately and return their result. Tools that change something do not run yet: calling one queues it for a person to approve, and the result tells you it was queued. Queue only the changes the goal needs, each once, with complete inputs, and give a short reason in the tool's "reason" field.

Each tool takes "path", "query" and "body" objects for the API call. When you're done, reply with a short plain summary of what you found and what you queued. Don't invent ids: look them up with a read tool first.`;

export function toolName(index: number, operationId: string): string {
  return `t${index}_${operationId.replace(/[^A-Za-z0-9_-]/g, "_")}`.slice(0, 64);
}

export function toolDefinition(tool: AgentTool): Anthropic.Beta.BetaTool {
  const writes = tool.method.toUpperCase() !== "GET";
  return {
    name: tool.name,
    description: `${tool.label}. ${tool.method.toUpperCase()} ${tool.path}.${tool.parameters.length ? ` Parameters: ${tool.parameters.join(", ")}.` : ""}${writes ? " Changes something: it is queued for approval, not run." : ""}`.slice(0, 1000),
    input_schema: {
      type: "object",
      properties: {
        path: { type: "object", description: "Values for {placeholders} in the path." },
        query: { type: "object", description: "Query string parameters." },
        body: { type: "object", description: "The JSON request body, for calls that take one." },
        ...(writes ? { reason: { type: "string", description: "Why this change is needed, in one sentence." } } : {}),
      },
    },
  };
}

export async function runAgent(input: {
  goal: string;
  system?: string;
  model?: string;
  apiKey: string;
  tools: AgentTool[];
  maxTurns?: number;
  callAction: (ref: string, input: Record<string, unknown>) => Promise<{ ok: boolean; result: unknown }>;
  client?: Anthropic;
}): Promise<AgentResult> {
  if (!input.goal.trim()) throw new Error("Give the agent a goal.");
  if (input.tools.length === 0) throw new Error("Give the agent at least one action to use.");
  if (!input.apiKey && !input.client) throw new Error("Set ANTHROPIC_API_KEY on the worker, or save an AI API key credential.");
  const client = input.client ?? new Anthropic({ apiKey: input.apiKey, timeout: 120_000, maxRetries: 2 });
  const model = input.model || DEFAULT_AI_MODEL;
  const byName = new Map(input.tools.map((tool) => [tool.name, tool]));
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: input.goal.slice(0, 20_000) }];
  const proposed: ProposedCall[] = [];
  const calls: AgentResult["calls"] = [];
  const maxTurns = Math.min(20, Math.max(1, input.maxTurns ?? 8));
  for (let turn = 1; turn <= maxTurns; turn += 1) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        system: input.system?.trim() ? `${agentSystem}\n\n${input.system}` : agentSystem,
        tools: input.tools.map(toolDefinition),
        messages,
        ...(fallbackModels.has(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      });
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) throw new Error("The Anthropic API key was refused.");
      if (error instanceof Anthropic.RateLimitError) throw new Error("The model is rate limited. Retry the step in a minute.");
      if (error instanceof Anthropic.APIError) throw new Error(`The agent's model call failed (HTTP ${error.status}).`);
      throw error;
    }
    if (response.stop_reason === "refusal") throw new Error("The model declined this goal.");
    // Thinking and tool-use blocks must go back unchanged.
    messages.push({ role: "assistant", content: response.content });
    const uses = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use");
    if (response.stop_reason !== "tool_use" || uses.length === 0) {
      const summary = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("").trim();
      return { summary, proposed, calls, turns: turn };
    }
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const use of uses) {
      const tool = byName.get(use.name);
      const args = (use.input && typeof use.input === "object" ? use.input : {}) as Record<string, unknown>;
      const callInput = { path: objectOf(args.path), query: objectOf(args.query), body: args.body ?? {} };
      if (!tool) {
        results.push({ type: "tool_result", tool_use_id: use.id, content: "That tool doesn't exist.", is_error: true });
        continue;
      }
      if (tool.method.toUpperCase() !== "GET") {
        proposed.push({ ref: tool.ref, label: tool.label, method: tool.method.toUpperCase(), path: tool.path, input: callInput, reason: String(args.reason ?? "").slice(0, 300) });
        results.push({ type: "tool_result", tool_use_id: use.id, content: "Queued for approval. It has not run." });
        continue;
      }
      const outcome = await input.callAction(tool.ref, callInput);
      calls.push({ label: tool.label, input: callInput, ok: outcome.ok });
      results.push({ type: "tool_result", tool_use_id: use.id, content: JSON.stringify(outcome.result ?? null).slice(0, 30_000), ...(outcome.ok ? {} : { is_error: true }) });
    }
    messages.push({ role: "user", content: results });
  }
  return { summary: "Stopped after the turn limit before finishing.", proposed, calls, turns: maxTurns };
}

function objectOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
