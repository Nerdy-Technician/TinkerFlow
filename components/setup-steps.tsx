export const setupSteps = [
  { id: "account", label: "Admin account" },
  { id: "instance", label: "This instance" },
  { id: "security", label: "Security" },
  { id: "apps", label: "First app" },
] as const;

export type SetupStepId = (typeof setupSteps)[number]["id"];

export function SetupSteps({ current }: { current: SetupStepId }) {
  const index = setupSteps.findIndex((step) => step.id === current);
  return (
    <nav aria-label="Setup progress" className="grid gap-2">
      <p className="text-[11px] tracking-[0.09em] text-muted uppercase">
        Step {index + 1} of {setupSteps.length} · {setupSteps[index]?.label}
      </p>
      <ol className="grid grid-cols-4 gap-1.5">
        {setupSteps.map((step, position) => (
          <li key={step.id} aria-current={position === index ? "step" : undefined} className={`h-1 rounded-full ${position <= index ? "bg-[var(--ember)]" : "bg-line"}`}>
            <span className="sr-only">
              {step.label}
              {position < index ? " (done)" : ""}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
