export type History<T> = { past: T[]; future: T[] };

const LIMIT = 50;

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [] };
}

// Call with the state as it was before a change.
export function record<T>(history: History<T>, before: T): History<T> {
  return { past: [...history.past, before].slice(-LIMIT), future: [] };
}

export function undo<T>(history: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = history.past.at(-1);
  if (value === undefined) return null;
  return { history: { past: history.past.slice(0, -1), future: [current, ...history.future] }, value };
}

export function redo<T>(history: History<T>, current: T): { history: History<T>; value: T } | null {
  const [value, ...rest] = history.future;
  if (value === undefined) return null;
  return { history: { past: [...history.past, current].slice(-LIMIT), future: rest }, value };
}

const rank: Record<string, number> = { failed: 3, waiting: 2, succeeded: 1 };

// The latest, worst status per step: a loop that failed once shows as failed.
export function stepStatuses(rows: { stepKey: string; status: string }[]): Map<string, string> {
  const statuses = new Map<string, string>();
  for (const row of rows) {
    const previous = statuses.get(row.stepKey);
    if (!previous || (rank[row.status] ?? 0) >= (rank[previous] ?? 0)) statuses.set(row.stepKey, row.status);
  }
  return statuses;
}

export function runSummary(stepKeys: string[], rows: { stepKey: string; status: string }[]) {
  const statuses = stepStatuses(rows);
  let succeeded = 0;
  let failed = 0;
  for (const key of stepKeys) {
    const status = statuses.get(key);
    if (status === "succeeded") succeeded += 1;
    else if (status === "failed") failed += 1;
  }
  return { succeeded, failed, skipped: stepKeys.length - succeeded - failed, total: stepKeys.length };
}

export function runsPerDay(createdAt: Date[], now: Date, days = 14): { day: string; count: number }[] {
  const out: { day: string; count: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    out.push({ day: new Date(now.getTime() - offset * 86_400_000).toISOString().slice(0, 10), count: 0 });
  }
  const index = new Map(out.map((item, position) => [item.day, position]));
  for (const date of createdAt) {
    const position = index.get(date.toISOString().slice(0, 10));
    if (position !== undefined) out[position]!.count += 1;
  }
  return out;
}

const COALESCE_MS = 1000;

// Structural changes (no key) are always their own undo step. Typing in one field
// within a second of the last keystroke in that same field is one step.
export function shouldRecord(last: { key: string | undefined; at: number } | null, key: string | undefined, now: number): boolean {
  if (!key || !last || last.key !== key) return true;
  return now - last.at > COALESCE_MS;
}
