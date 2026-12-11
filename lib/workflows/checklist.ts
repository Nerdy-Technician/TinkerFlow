export type ChecklistInput = {
  stepCount: number;
  errorWorkflowId: string;
  errorListeners: number;
  minutesSaved: number;
  notifications: { email: boolean; channel: boolean };
  lastRunStatus: string | null;
  missingCredentials: string[];
  trigger: string;
};

export type ChecklistItem = { id: string; label: string; done: boolean; detail: string; href?: string; target?: "settings" | "steps" };

// What to check before a workflow runs unattended. Each item says why it matters and where to fix it.
export function productionChecklist(input: ChecklistInput): ChecklistItem[] {
  const hasErrorPath = Boolean(input.errorWorkflowId) || input.errorListeners > 0 || input.trigger === "error";
  return [
    {
      id: "steps",
      label: "Has steps",
      done: input.stepCount > 0,
      detail: input.stepCount > 0 ? `${input.stepCount} step${input.stepCount === 1 ? "" : "s"}.` : "A run would do nothing. Add a step from the palette.",
      target: "steps",
    },
    {
      id: "credentials",
      label: "Credentials saved",
      done: input.missingCredentials.length === 0,
      detail: input.missingCredentials.length === 0 ? "Every app step has a credential." : `No credential for ${input.missingCredentials.join(", ")}.`,
      target: "steps",
    },
    {
      id: "tested",
      label: "Ran successfully",
      done: input.lastRunStatus === "succeeded",
      detail: input.lastRunStatus === null ? "Not run yet. Execute it once with sample input." : input.lastRunStatus === "succeeded" ? "The last run succeeded." : `The last run ${input.lastRunStatus}.`,
    },
    {
      id: "error",
      label: "Error workflow",
      done: hasErrorPath,
      detail:
        input.trigger === "error"
          ? "This is an error workflow."
          : input.errorWorkflowId
            ? "A chosen workflow runs when this one fails."
            : input.errorListeners > 0
              ? `${input.errorListeners} "When a workflow fails" workflow${input.errorListeners === 1 ? " catches" : "s catch"} failures.`
              : "Nothing runs when this fails. Pick an error workflow in Settings.",
      target: "settings",
    },
    {
      id: "notify",
      label: "Failure notifications",
      done: input.notifications.email || input.notifications.channel,
      detail: input.notifications.email || input.notifications.channel ? "Failures are sent to the instance's alert email or channel." : "No one hears about failures. Set an alert email or channel under Settings → General.",
      href: "/settings/general",
    },
    {
      id: "time",
      label: "Time saved",
      done: input.minutesSaved > 0,
      detail: input.minutesSaved > 0 ? `${input.minutesSaved} min per successful run.` : "Say how long this takes by hand, so reports can show the time saved.",
      target: "settings",
    },
  ];
}
