import type { IconName } from "@/components/ui";

const labels: Record<string, { label: string; icon: IconName }> = {
  manual: { label: "Manual", icon: "hand" },
  webhook: { label: "Webhook", icon: "hook" },
  schedule: { label: "Schedule", icon: "clock" },
  cron: { label: "Schedule", icon: "clock" },
  form: { label: "Form", icon: "upload" },
  error: { label: "On error", icon: "bolt" },
  poll: { label: "App event", icon: "history" },
  email: { label: "Email", icon: "mail" },
  imap: { label: "Email", icon: "mail" },
  api: { label: "API", icon: "braces" },
  retry: { label: "Retry", icon: "repeat" },
  "auto-retry": { label: "Auto retry", icon: "repeat" },
};

// Runs from before sources were recorded have none, so fall back to the workflow's trigger.
export function runSource(source: string, triggerType: string): { label: string; icon: IconName } {
  return labels[source] ?? labels[triggerType] ?? { label: source || "Manual", icon: "play" };
}
