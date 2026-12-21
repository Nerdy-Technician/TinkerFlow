import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { runAgent, toolDefinition, toolName, type AgentTool } from "./agent";
import { executeRun } from "./execute";

const tools: AgentTool[] = [
  { ref: "op-list", name: toolName(0, "agents_retrieve"), label: "Tactical: List agents", method: "GET", path: "/agents/", parameters: ["client"] },
  { ref: "op-svc", name: toolName(1, "services_create"), label: "Tactical: Restart a service", method: "POST", path: "/services/{agent_id}/{svcname}/", parameters: ["agent_id", "svcname"] },
];

// A stand-in for the SDK that answers with the given turns in order and records each request.
function scripted(turns: Anthropic.Beta.BetaContentBlock[][]) {
  const requests: unknown[] = [];
  let index = 0;
  const client = {
    beta: {
      messages: {
        create: async (body: unknown) => {
          requests.push(JSON.parse(JSON.stringify(body)));
          const content = turns[index++] ?? [];
          return { content, stop_reason: content.some((block) => block.type === "tool_use") ? "tool_use" : "end_turn" };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, requests };
}

const use = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input }) as unknown as Anthropic.Beta.BetaContentBlock;
const text = (value: string) => ({ type: "text", text: value, citations: null }) as unknown as Anthropic.Beta.BetaContentBlock;

describe("agent step", () => {
  it("runs reads, queues writes, and reports both", async () => {
    const { client, requests } = scripted([
      [use("u1", tools[0]!.name, { query: { client: "Acme" } })],
      [use("u2", tools[1]!.name, { path: { agent_id: "a-7", svcname: "Spooler" }, body: { action: "restart" }, reason: "The spooler is stuck." })],
      [text("Found ACME-PC07 and queued a spooler restart.")],
    ]);
    const called: unknown[] = [];
    const result = await runAgent({
      goal: "Restart the print spooler on Acme's front desk PC",
      apiKey: "",
      client,
      tools,
      callAction: async (ref, input) => {
        called.push({ ref, input });
        return { ok: true, result: [{ agent_id: "a-7", hostname: "ACME-PC07" }] };
      },
    });
    expect(called).toEqual([{ ref: "op-list", input: { path: {}, query: { client: "Acme" }, body: {} } }]);
    expect(result.proposed).toEqual([{ ref: "op-svc", label: "Tactical: Restart a service", method: "POST", path: "/services/{agent_id}/{svcname}/", input: { path: { agent_id: "a-7", svcname: "Spooler" }, query: {}, body: { action: "restart" } }, reason: "The spooler is stuck." }]);
    expect(result.summary).toBe("Found ACME-PC07 and queued a spooler restart.");
    // The second request carries the first tool's result back.
    const second = requests[1] as { messages: { role: string; content: unknown }[] };
    expect(JSON.stringify(second.messages.at(-1))).toContain("ACME-PC07");
  });

  it("marks tools that change things", () => {
    expect(toolDefinition(tools[1]!).description).toContain("queued for approval");
    expect(toolDefinition(tools[0]!).description).not.toContain("queued");
  });

  it("waits for approval when the agent proposes changes, then runs exactly those", async () => {
    const proposed = [{ ref: "op-svc", label: "Restart", method: "POST", path: "/x", input: { path: {}, query: {}, body: {} }, reason: "" }];
    const step = { key: "fix", kind: "agent", method: "", path: "", inputTemplate: {}, config: { goal: "Fix it" }, integration: null };
    const waiting = await executeRun({ trigger: { body: {} }, fetch, steps: [step], runAgent: async () => ({ summary: "s", proposed, calls: [], turns: 1 }) });
    expect(waiting.status).toBe("waiting");
    const ran: unknown[] = [];
    const approved = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [step],
      decisions: { fix: "approved" },
      proposals: { fix: proposed },
      runAgent: async () => {
        throw new Error("The model must not be asked again after approval");
      },
      runProposals: async (calls) => {
        ran.push(...calls);
        return calls.map((call) => ({ label: call.label, ok: true, result: {} }));
      },
    });
    expect(approved.status).toBe("succeeded");
    expect(ran).toEqual(proposed);
    const rejected = await executeRun({ trigger: { body: {} }, fetch, steps: [step], decisions: { fix: "rejected" } });
    expect(rejected.status).toBe("failed");
  });
});
