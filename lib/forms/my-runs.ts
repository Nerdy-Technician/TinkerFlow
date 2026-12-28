// Runs submitted from this browser, kept in a cookie so a client on a public portal can see their requests
// without an account. Only run IDs are stored; a run is shown only if it belongs to one of the portal's forms.
export const myRunsCookie = "tf_my_runs";
const keep = 20;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readMyRuns(value: string | undefined): string[] {
  return (value ?? "").split(",").filter((id) => uuid.test(id)).slice(0, keep);
}

export function addMyRun(value: string | undefined, runId: string): string {
  return [runId, ...readMyRuns(value).filter((id) => id !== runId)].slice(0, keep).join(",");
}

export const portalStatus: Record<string, { text: string; tone: "ok" | "bad" | "warn" | "muted" }> = {
  queued: { text: "Received", tone: "muted" },
  running: { text: "In progress", tone: "warn" },
  waiting: { text: "Waiting for approval", tone: "warn" },
  succeeded: { text: "Done", tone: "ok" },
  failed: { text: "Could not finish", tone: "bad" },
};
