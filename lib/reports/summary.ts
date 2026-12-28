// Pure helpers for the dashboard's time-saved report.

export const reportRanges = [7, 30, 90] as const;
export type ReportRange = (typeof reportRanges)[number];

export function parseRange(value: string | undefined): ReportRange {
  const days = Number(value);
  return (reportRanges as readonly number[]).includes(days) ? (days as ReportRange) : 30;
}

// The first day in the report, at UTC midnight, so a 7-day report covers today and the six days before.
export function rangeStart(days: number, now = new Date()): Date {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return `${hours >= 100 ? Math.round(hours) : Math.round(hours * 10) / 10} h`;
}

// Success rate over finished runs only, so queued and running ones don't drag it down.
export function successRate(succeeded: number, failed: number): number | null {
  const finished = succeeded + failed;
  return finished === 0 ? null : Math.round((succeeded / finished) * 100);
}

export type DayPoint = { day: string; minutes: number; runs: number };

// One point per day across the range, with zeros for days that had no runs.
export function fillDays(points: DayPoint[], start: Date, days: number): DayPoint[] {
  const byDay = new Map(points.map((point) => [point.day, point]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const day = date.toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, minutes: 0, runs: 0 };
  });
}
