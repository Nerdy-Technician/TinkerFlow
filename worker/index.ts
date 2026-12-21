import { randomUUID } from "node:crypto";
import { loadLocalEnv } from "../lib/env/load";
import { applyMigrations } from "../lib/db/migrate";
import { enqueueDueCrons, enqueueDueMail, enqueueDuePolls, claimNextRunId, processClaimedRun } from "../lib/runs/process";
import { beat, pruneExpiredRuns } from "../lib/runs/maintenance";
import { parseWorkerLabels } from "../lib/runs/pools";
import { sendDueReports } from "../lib/reports/tenant";

loadLocalEnv();

const pollMs = 1000;
const beatMs = 10_000;
const pruneMs = 60 * 60_000;

async function loop() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!process.env.CREDENTIALS_KEY) throw new Error("CREDENTIALS_KEY is not set");
  await applyMigrations();
  const workerId = randomUUID();
  const startedAt = new Date();
  const pools = parseWorkerLabels(process.env.WORKER_LABELS);
  const labelText = pools.any ? "*" : pools.labels.join(",");
  let processed = 0;
  let lastBeat = 0;
  let lastPrune = 0;
  let lastCronMinute = -1;
  let lastWatch = 0;
  let lastReports = 0;
  console.log(`TinkerFlow worker ${workerId.slice(0, 8)} watching ${pools.central ? "unlabeled workflows" : labelText || "no pools"}`);
  for (;;) {
    const now = new Date();
    if (now.getTime() - lastBeat >= beatMs) {
      lastBeat = now.getTime();
      await beat(workerId, startedAt, processed, labelText).catch((error: unknown) => console.error("heartbeat failed", error));
    }
    if (now.getTime() - lastPrune >= pruneMs) {
      lastPrune = now.getTime();
      const removed = await pruneExpiredRuns().catch((error: unknown) => {
        console.error("pruning failed", error);
        return 0;
      });
      if (removed > 0) console.log(`pruned ${removed} old run${removed === 1 ? "" : "s"}`);
    }
    if (now.getUTCMinutes() !== lastCronMinute) {
      lastCronMinute = now.getUTCMinutes();
      const queued = await enqueueDueCrons(now);
      if (queued > 0) console.log(`queued ${queued} cron run${queued === 1 ? "" : "s"}`);
    }
    if (now.getTime() - lastWatch >= 30_000) {
      lastWatch = now.getTime();
      const polled = await enqueueDuePolls(now).catch((error: unknown) => {
        console.error("polling failed", error);
        return 0;
      });
      const mailed = await enqueueDueMail(now).catch((error: unknown) => {
        console.error("mail check failed", error);
        return 0;
      });
      if (polled + mailed > 0) console.log(`queued ${polled + mailed} watched run${polled + mailed === 1 ? "" : "s"}`);
    }
    if (now.getTime() - lastReports >= 5 * 60_000) {
      lastReports = now.getTime();
      const sent = await sendDueReports(now).catch((error: unknown) => {
        console.error("tenant reports failed", error);
        return 0;
      });
      if (sent > 0) console.log(`sent ${sent} tenant report${sent === 1 ? "" : "s"}`);
    }
    const runId = await claimNextRunId();
    if (runId) {
      console.log(`running ${runId}`);
      await processClaimedRun(runId);
      processed += 1;
      continue;
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

loop().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
