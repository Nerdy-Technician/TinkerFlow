import { formatMinutes, successRate } from "./summary";

export const reportSchedules = ["off", "weekly", "monthly"] as const;
export type ReportSchedule = (typeof reportSchedules)[number];

// Weekly reports go out on Monday and monthly ones on the 1st, from 08:00 UTC, once each.
export function reportDue(schedule: string, lastSent: Date | null, now = new Date()): boolean {
  if (schedule !== "weekly" && schedule !== "monthly") return false;
  if (now.getUTCHours() < 8) return false;
  if (schedule === "weekly" && now.getUTCDay() !== 1) return false;
  if (schedule === "monthly" && now.getUTCDate() !== 1) return false;
  if (!lastSent) return true;
  return now.getTime() - lastSent.getTime() > 20 * 60 * 60 * 1000;
}

export function reportDays(schedule: string): number {
  return schedule === "monthly" ? 30 : 7;
}

export function parseRecipients(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((address) => address.trim().toLowerCase())
        .filter((address) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)),
    ),
  ].slice(0, 20);
}

type ReportNumbers = {
  totals: { runs: number; succeeded: number; failed: number; minutes: number };
  topWorkflows: { name: string; runs: number; minutes: number }[];
};

export function reportText(input: { tenant: string; instance: string; days: number; report: ReportNumbers; link: string }): { subject: string; text: string } {
  const { totals, topWorkflows } = input.report;
  const rate = successRate(totals.succeeded, totals.failed);
  const lines = [
    `${input.tenant}: automation report for the last ${input.days} days`,
    "",
    `Time saved: ${formatMinutes(totals.minutes)}`,
    `Runs: ${totals.runs} (${totals.succeeded} succeeded, ${totals.failed} failed)`,
    `Success rate: ${rate === null ? "no finished runs" : `${rate}%`}`,
    "",
    topWorkflows.length > 0 ? "Top workflows:" : "No workflows ran in this period.",
    ...topWorkflows.slice(0, 8).map((workflow) => `- ${workflow.name}: ${workflow.runs} ${workflow.runs === 1 ? "run" : "runs"}, ${formatMinutes(workflow.minutes)} saved`),
    "",
    `Full report: ${input.link}`,
    "",
    `Sent by ${input.instance}.`,
  ];
  return { subject: `${input.tenant}: ${formatMinutes(totals.minutes)} saved in the last ${input.days} days`, text: lines.join("\n") };
}
