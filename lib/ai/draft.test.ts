import { describe, expect, it } from "vitest";
import { acceptDraft, draftPrompt, type DraftAction, type DraftAnswer } from "./draft";

const actions: DraftAction[] = [
  { ref: "a1", id: "op-1", app: "HaloPSA", operationId: "get_ticket", method: "GET", path: "/Tickets/{id}", label: "Get ticket" },
  { ref: "a2", id: "op-2", app: "ntfy", operationId: "publish", method: "POST", path: "/", label: "Send notification" },
];

const answer = (patch: Partial<DraftAnswer> = {}): DraftAnswer => ({
  name: "High priority alert",
  triggerType: "webhook",
  cron: "",
  steps: [
    { key: "getTicket", kind: "action", action: "a1", settings: "{}", input: '{"path":{"id":"{{trigger.body.id}}"}}' },
    { key: "isHigh", kind: "switch", action: "", settings: '{"value":"{{steps.getTicket.json.priority}}","cases":["high"]}', input: "{}" },
    { key: "notify", kind: "action", action: "a2", settings: "{}", input: '{"body":{"topic":"helpdesk","message":"{{steps.getTicket.json.summary}}"}}' },
  ],
  links: [
    { from: "trigger", to: "getTicket", on: "always", port: "" },
    { from: "getTicket", to: "isHigh", on: "success", port: "" },
    { from: "isHigh", to: "notify", on: "success", port: "high" },
  ],
  notes: "Add a HaloPSA credential.",
  ...patch,
});

describe("drafting a workflow", () => {
  it("lists step kinds and installed actions by short id", () => {
    const prompt = draftPrompt("Alert on high tickets", actions);
    expect(prompt).toContain("a1 | HaloPSA | GET /Tickets/{id} | Get ticket");
    expect(prompt).toContain("switch:");
    expect(prompt).toContain("Alert on high tickets");
  });

  it("turns a good answer into a workflow laid out left to right", () => {
    const { workflow, notes } = acceptDraft(answer(), actions);
    expect(workflow.steps.map((step) => [step.stepKey, step.app, step.operationId, step.x])).toEqual([
      ["getTicket", "HaloPSA", "get_ticket", 280],
      ["isHigh", "", "", 560],
      ["notify", "ntfy", "publish", 840],
    ]);
    expect(workflow.steps[0]?.input).toEqual({ path: { id: "{{trigger.body.id}}" }, query: {}, body: {} });
    expect(workflow.edges[2]).toEqual({ from: "isHigh", to: "notify", on: "success", port: "high" });
    expect(notes).toBe("Add a HaloPSA credential.");
  });

  it("puts loop bodies under their loop", () => {
    const { workflow } = acceptDraft(
      answer({
        steps: [
          { key: "each", kind: "loop", action: "", settings: '{"items":"{{trigger.body.list}}"}', input: "{}" },
          { key: "ping", kind: "action", action: "a2", settings: "{}", input: "{}" },
        ],
        links: [
          { from: "trigger", to: "each", on: "always", port: "" },
          { from: "each", to: "ping", on: "success", port: "each" },
        ],
      }),
      actions,
    );
    expect(workflow.steps.map((step) => [step.x, step.y])).toEqual([
      [280, 0],
      [280, 170],
    ]);
  });

  it("refuses actions that aren't installed, bad JSON and broken links", () => {
    expect(() => acceptDraft(answer({ steps: [{ key: "x", kind: "action", action: "a99", settings: "{}", input: "{}" }], links: [] }), actions)).toThrow("isn't installed");
    expect(() => acceptDraft(answer({ steps: [{ key: "x", kind: "set", action: "", settings: "{oops", input: "{}" }], links: [] }), actions)).toThrow("wasn't valid JSON");
    expect(() => acceptDraft(answer({ links: [{ from: "getTicket", to: "nowhere", on: "success", port: "" }] }), actions)).toThrow("links don't fit together");
    expect(() => acceptDraft(answer({ steps: [answer().steps[0]!, answer().steps[0]!] }), actions)).toThrow("twice");
  });

  it("gives a cron workflow a schedule", () => {
    expect(acceptDraft(answer({ triggerType: "cron", cron: "" }), actions).workflow.cron).toBe("0 9 * * 1-5");
  });
});
