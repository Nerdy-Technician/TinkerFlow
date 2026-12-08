import { Cron } from "croner";

export function isCronDue(expression: string, now: Date, lastFiredAt: Date | null): boolean {
  let cron: Cron;
  try {
    cron = new Cron(expression, { timezone: "UTC", paused: true });
  } catch {
    return false;
  }
  const [previous] = cron.previousRuns(1, now);
  if (!previous) return false;
  if (now.getTime() - previous.getTime() >= 60_000) return false;
  if (lastFiredAt && lastFiredAt.getTime() >= previous.getTime()) return false;
  return true;
}
