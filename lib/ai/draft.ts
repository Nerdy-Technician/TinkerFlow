import { z } from "zod";
import { builtinConfig } from "../../components/editor/catalog";
import { expressionFilters } from "../runner/expression";
import { validateEdges } from "../workflows/graph";
import type { PortableStep, PortableWorkflow } from "../workflows/portable";
import { edgeOutcomes, stepKinds, triggerTypes, type EdgeOutcome, type TriggerType } from "../workflows/types";

// Drafting a workflow from a description. The model sees the step kinds and the installed app
// actions (by short id), answers in this shape, and the draft is checked before it's saved.

export const DraftAnswer = z.object({
  name: z.string(),
  triggerType: z.enum(triggerTypes),
  cron: z.string(),
  steps: z.array(
    z.object({
      key: z.string(),
      kind: z.enum(stepKinds),
      action: z.string(),
      settings: z.string(),
      input: z.string(),
    }),
  ),
  links: z.array(z.object({ from: z.string(), to: z.string(), on: z.enum(edgeOutcomes), port: z.string() })),
  notes: z.string(),
});
export type DraftAnswer = z.infer<typeof DraftAnswer>;

export type DraftAction = { ref: string; id: string; app: string; operationId: string; method: string; path: string; label: string };

export const draftSystem = `You design workflows for TinkerFlow, a workflow automation tool for IT teams and MSPs. Turn the user's description into one workflow.

A workflow has a trigger (manual, webhook, cron, form, error, poll or imap) and steps joined by links. The first step links from "trigger" with on "always". Links fire on "success", "failure" or "always". A loop step's body links from the loop with port "each"; a switch step's links use the case name as the port.

Each step has a key (camelCase, unique, such as getTicket), a kind, and:
- For kind "action": "action" is the id of one of the installed app actions listed by the user, and "input" is a JSON object string with "path", "query" and "body" objects for that call. Leave "settings" as "{}".
- For any other kind: "action" is "", "input" is "{}", and "settings" is a JSON object string shaped like that kind's example below.

Only use actions from the list. When the job needs an app that isn't installed, use an "http" step and say so in notes.

Values can reference earlier data with {{ }} placeholders: {{trigger.body.field}}, {{steps.<key>.json.field}}, {{vars.<name>}} and {{item}} inside a loop. Filters follow a |, such as {{ steps.list.json | where("status", "open") | length }}. Filters: ${expressionFilters.map((filter) => filter.name).join(", ")}.

Keep workflows small and readable: the fewest steps that do the job. For cron use a 5-field UTC expression, otherwise cron is "". In notes, list what the user must set up (credentials, variables, webhook URLs) in a few short sentences.`;

export function draftPrompt(description: string, actions: DraftAction[]): string {
  const kinds = stepKinds
    .filter((kind) => kind !== "action")
    .map((kind) => `${kind}: ${builtinConfig[kind].replace(/\s+/g, " ")}`)
    .join("\n");
  const catalog = actions.length > 0 ? actions.map((action) => `${action.ref} | ${action.app} | ${action.method} ${action.path} | ${action.label}`).join("\n") : "(no apps installed)";
  return `Step kinds and their settings:\n${kinds}\n\nInstalled app actions (id | app | call | what it does):\n${catalog}\n\nDescription:\n${description.trim()}`;
}

function parseObject(text: string, what: string): Record<string, unknown> {
  if (!text.trim()) return {};
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(`The draft's ${what} wasn't valid JSON.`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`The draft's ${what} wasn't a JSON object.`);
  return value as Record<string, unknown>;
}

// Checks the model's answer and turns it into a workflow ready to insert, laid out left to right.
export function acceptDraft(answer: DraftAnswer, actions: DraftAction[]): { workflow: PortableWorkflow; notes: string } {
  const byRef = new Map(actions.map((action) => [action.ref, action]));
  const keys = new Set<string>();
  const loopBodies = new Set(answer.links.filter((link) => link.port === "each").map((link) => link.to));
  let column = 0;
  const steps: PortableStep[] = answer.steps.map((step) => {
    const key = step.key.trim().replace(/[^A-Za-z0-9_-]/g, "");
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(key)) throw new Error(`The draft has a step key "${step.key}" that can't be used.`);
    if (keys.has(key)) throw new Error(`The draft uses the step key ${key} twice.`);
    keys.add(key);
    const position = loopBodies.has(step.key) ? { x: 280 * column, y: 170 } : { x: 280 * ++column, y: 0 };
    if (step.kind === "action") {
      const action = byRef.get(step.action.trim());
      if (!action) throw new Error(`Step ${key} uses an action that isn't installed.`);
      const input = parseObject(step.input, `input for ${key}`);
      return { stepKey: key, kind: "action", app: action.app, operationId: action.operationId, input: { path: {}, query: {}, body: {}, ...input }, ...position };
    }
    return { stepKey: key, kind: step.kind, app: "", operationId: "", config: parseObject(step.settings, `settings for ${key}`), input: {}, ...position };
  });
  const edges = answer.links.map((link) => ({ from: link.from.trim(), to: link.to.trim(), on: link.on as EdgeOutcome, ...(link.port ? { port: link.port } : {}) }));
  const problem = validateEdges(edges, keys);
  if (problem) throw new Error(`The draft's links don't fit together: ${problem}`);
  const triggerType = answer.triggerType as TriggerType;
  const cron = triggerType === "cron" ? answer.cron.trim() || "0 9 * * 1-5" : "";
  return {
    workflow: { name: answer.name.trim().slice(0, 120) || "Drafted workflow", triggerType, cron, steps, edges },
    notes: answer.notes.trim().slice(0, 1000),
  };
}
