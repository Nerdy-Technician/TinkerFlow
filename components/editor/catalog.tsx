import type { StepKind, TriggerType } from "@/lib/workflows/types";
import { Icon, type IconName } from "../ui";

export type BuiltinKind = Exclude<StepKind, "action">;

export const builtinMarks: Record<Exclude<StepKind, "action">, { icon: IconName; tone: string }> = {
  http: { icon: "globe", tone: "var(--mark-http)" },
  code: { icon: "braces", tone: "var(--mark-code)" },
  set: { icon: "sliders", tone: "var(--mark-set)" },
  filter: { icon: "funnel", tone: "var(--mark-filter)" },
  map: { icon: "reshape", tone: "var(--mark-map)" },
  merge: { icon: "fork", tone: "var(--mark-merge)" },
  join: { icon: "fork", tone: "var(--mark-flow)" },
  loop: { icon: "repeat", tone: "var(--mark-loop)" },
  switch: { icon: "branch", tone: "var(--mark-switch)" },
  wait: { icon: "clock", tone: "var(--mark-wait)" },
  stop: { icon: "halt", tone: "var(--mark-stop)" },
  workflow: { icon: "flow", tone: "var(--mark-flow)" },
  email: { icon: "mail", tone: "var(--mark-mail)" },
  ssh: { icon: "terminal", tone: "var(--mark-ssh)" },
  sql: { icon: "database", tone: "var(--mark-sql)" },
  ai: { icon: "spark", tone: "var(--mark-ai)" },
  respond: { icon: "reply", tone: "var(--mark-reply)" },
  approval: { icon: "stamp", tone: "var(--mark-approve)" },
  notify: { icon: "hook", tone: "var(--mark-mail)" },
  store: { icon: "database", tone: "var(--mark-sql)" },
  agent: { icon: "spark", tone: "var(--mark-ai)" },
};

export function BuiltinMark({ kind, className = "h-6 w-6" }: { kind: Exclude<StepKind, "action">; className?: string }) {
  const mark = builtinMarks[kind];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-md ${className}`} style={{ background: `color-mix(in srgb, ${mark.tone} 18%, transparent)`, color: mark.tone }}>
      <Icon name={mark.icon} className="h-3.5 w-3.5" />
    </span>
  );
}

export const builtinLabels: Record<Exclude<StepKind, "action">, string> = {
  http: "HTTP request",
  code: "Code",
  set: "Set fields",
  filter: "Filter",
  map: "Map",
  merge: "Merge",
  join: "Join",
  loop: "Loop",
  switch: "Switch",
  wait: "Wait",
  stop: "Stop",
  workflow: "Sub-workflow",
  email: "Email",
  ssh: "SSH",
  sql: "Database",
  ai: "AI",
  respond: "Respond",
  approval: "Approval",
  notify: "Notify",
  store: "Store",
  agent: "Agent",
};

export const builtinConfig: Record<Exclude<StepKind, "action">, string> = {
  http: '{\n  "method": "GET",\n  "url": "https://",\n  "allowPrivateNetwork": false\n}',
  code: '{\n  "language": "javascript",\n  "source": "return input"\n}',
  set: '{\n  "values": {}\n}',
  filter: '{\n  "items": "{{steps.list.json}}",\n  "where": { "left": "{{item.ok}}", "op": "equals", "right": "true" }\n}',
  map: '{\n  "items": "{{steps.list.json}}",\n  "as": { "id": "{{item.id}}" }\n}',
  merge: '{\n  "mode": "concat",\n  "sources": []\n}',
  join: '{\n  "mode": "all"\n}',
  loop: '{\n  "items": "{{steps.list.json}}",\n  "batchSize": 1,\n  "concurrency": 1\n}',
  switch: '{\n  "value": "{{trigger.body.status}}",\n  "cases": ["open", "closed"]\n}',
  wait: '{\n  "seconds": 5\n}',
  stop: '{\n  "message": "Stopped"\n}',
  workflow: '{\n  "workflowId": "",\n  "input": {}\n}',
  email: '{\n  "credentialId": "",\n  "to": "",\n  "subject": "",\n  "text": ""\n}',
  ssh: '{\n  "host": "",\n  "port": 22,\n  "username": "",\n  "command": "",\n  "allowPrivateNetwork": true\n}',
  sql: '{\n  "query": "select 1",\n  "params": [],\n  "allowPrivateNetwork": true\n}',
  ai: '{\n  "prompt": "",\n  "model": "",\n  "system": "",\n  "schema": null\n}',
  respond: '{\n  "status": 200,\n  "body": { "ok": true }\n}',
  approval: '{\n  "to": "",\n  "credentialId": ""\n}',
  notify: '{\n  "credentialId": "",\n  "title": "",\n  "text": ""\n}',
  agent: '{\n  "goal": "Find the agent called {{trigger.body.host}} and restart its Print Spooler service.",\n  "apps": [],\n  "tools": [],\n  "to": "",\n  "maxTurns": 8\n}',
  store: '{\n  "op": "set",\n  "key": "seen.ticket",\n  "value": "{{trigger.body.id}}"\n}',
};

export const triggerIcons: Record<TriggerType, IconName> = { manual: "hand", webhook: "hook", cron: "clock", form: "upload", error: "bolt", poll: "history", imap: "hook" };

export function triggerLabel(trigger: TriggerType) {
  if (trigger === "webhook") return "Webhook";
  if (trigger === "cron") return "Schedule";
  if (trigger === "form") return "Form";
  if (trigger === "error") return "On error";
  if (trigger === "poll") return "App event";
  if (trigger === "imap") return "Email";
  return "Manual";
}

// "What happens next?" The palette groups every built-in step; the Apps group is the installed apps' actions.
export const paletteGroups: { id: string; label: string; hint: string; kinds: BuiltinKind[] }[] = [
  { id: "ai", label: "AI", hint: "Ask a model to classify or draft, or let an agent use your apps.", kinds: ["ai", "agent"] },
  { id: "data", label: "Data", hint: "Shape, filter and keep data between runs.", kinds: ["set", "filter", "map", "merge", "store", "sql"] },
  { id: "flow", label: "Flow", hint: "Branch, join branches, loop, wait, stop or call another workflow.", kinds: ["switch", "join", "loop", "wait", "stop", "workflow"] },
  { id: "core", label: "Core", hint: "Call any URL, run code or a command, send a message.", kinds: ["http", "code", "ssh", "email", "notify", "respond"] },
  { id: "human", label: "Human review", hint: "Wait for a person to approve before carrying on.", kinds: ["approval"] },
];
export const triggerTiles: TriggerType[] = ["manual", "webhook", "cron", "form", "poll", "imap", "error"];
