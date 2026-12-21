import { ConfirmButton } from "@/components/confirm-button";
import { Notices, Pill, Section, TimeAgo } from "@/components/ui";
import { pruneRunsNow } from "@/lib/actions/admin";
import { requireAdminPage } from "@/lib/auth/session";
import { getSql } from "@/lib/db/client";
import { workerHealth } from "@/lib/runs/health";
import { publicUrlReadyForOutside, resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

export default async function SystemPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  await requireAdminPage();
  const { error, notice } = await searchParams;
  const settings = await getSettings();
  const health = await workerHealth();
  const workers = health.workers.slice(0, 20);
  const [stats] = await getSql()<
    {
      queued: number;
      running: number;
      oldest_queued: Date | null;
      ok_24h: number;
      failed_24h: number;
      total_runs: number;
      workflows: number;
      apps: number;
      users: number;
      variables: number;
      db_size: string;
    }[]
  >`
    SELECT
      (SELECT count(*)::int FROM runs WHERE status = 'queued') AS queued,
      (SELECT count(*)::int FROM runs WHERE status = 'running') AS running,
      (SELECT min(created_at) FROM runs WHERE status = 'queued') AS oldest_queued,
      (SELECT count(*)::int FROM runs WHERE status = 'succeeded' AND created_at > now() - interval '24 hours') AS ok_24h,
      (SELECT count(*)::int FROM runs WHERE status = 'failed' AND created_at > now() - interval '24 hours') AS failed_24h,
      (SELECT count(*)::int FROM runs) AS total_runs,
      (SELECT count(*)::int FROM workflows) AS workflows,
      (SELECT count(*)::int FROM integrations) AS apps,
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM variables) AS variables,
      pg_size_pretty(pg_database_size(current_database())) AS db_size
  `;
  const online = workers.filter((worker) => worker.online);
  const total24 = (stats?.ok_24h ?? 0) + (stats?.failed_24h ?? 0);
  const publicUrl = resolvePublicUrl(settings.publicUrl);
  const outside = publicUrlReadyForOutside(publicUrl);
  const checks: [string, boolean, string][] = [
    ["AUTH_SECRET", Boolean(process.env.AUTH_SECRET) && process.env.AUTH_SECRET !== "replace-with-openssl-rand-base64-32", "Environment only. Signs sessions. Use openssl rand -base64 32."],
    ["CREDENTIALS_KEY", Boolean(process.env.CREDENTIALS_KEY), "Environment only. Encrypts credentials and secret variables. Back it up."],
    ["DATABASE_URL", Boolean(process.env.DATABASE_URL), "Environment only. Postgres connection."],
    ["Public URL", Boolean(publicUrl), `${publicUrl}. Set under General, or AUTH_URL.`],
    ["Reachable outside the LAN", outside.ok, outside.detail],
    ["AI model", true, settings.aiModel || process.env.AI_MODEL || "Claude Opus 5.5 by default. Override under General or with AI_MODEL."],
  ];

  return (
    <>
      <Notices error={error} notice={notice} />
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4 [&>div]:bg-surface [&>div]:px-4 [&>div]:py-3">
        <Stat label="Workers online" value={online.length} tone={online.length === 0 ? "text-bad" : "text-ok"} />
        <Stat label="Queued" value={stats?.queued ?? 0} tone={(stats?.queued ?? 0) > 0 && online.length === 0 ? "text-warn" : undefined} />
        <Stat label="Runs, 24h" value={total24} />
        <Stat label="Failed, 24h" value={stats?.failed_24h ?? 0} tone={(stats?.failed_24h ?? 0) > 0 ? "text-bad" : undefined} />
      </dl>

      <Section
        title="Workers"
        description={online.length === 0 ? "No worker has checked in for 30 seconds. Start one with npm run worker." : "Workers check in every 10 seconds."}
        actions={
          <a href="/metrics" className="btn btn-sm" target="_blank" rel="noreferrer">
            /metrics
          </a>
        }
        flush
      >
        {health.pools.length > 1 || health.pools.some((pool) => pool.name) ? (
          <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-2">
            <span className="eyebrow mr-1 self-center">Pools</span>
            {health.pools.map((pool) => (
              <Pill key={pool.name || "default"} tone={pool.online > 0 ? "ok" : "warn"}>
                {pool.name || "default"} · {pool.online}
              </Pill>
            ))}
          </div>
        ) : null}
        {workers.length === 0 ? <p className="p-4 text-[13px] text-muted">No worker has ever checked in.</p> : null}
        <ul>
          {workers.map((worker) => {
            const up = worker.online;
            return (
              <li key={worker.id} className="grid grid-cols-[6rem_minmax(0,1fr)_7rem_8rem_8rem_6rem] items-center gap-3 border-b border-line px-4 py-2 text-xs last:border-b-0">
                <Pill tone={up ? "ok" : "muted"}>{up ? "online" : "offline"}</Pill>
                <span className="min-w-0 truncate">
                  <span className="font-mono">{worker.id.slice(0, 8)}</span>
                  <span className="ml-2 text-muted">{worker.hostname}</span>
                </span>
                <span className="truncate font-mono text-muted" title="WORKER_LABELS">
                  {worker.labels || "default"}
                </span>
                <span className="text-muted">up since <TimeAgo date={worker.startedAt} bare /></span>
                <span className="text-muted">seen <TimeAgo date={worker.seenAt} /></span>
                <span className="text-right font-mono">{worker.runsProcessed} runs</span>
              </li>
            );
          })}
        </ul>
        {stats?.oldest_queued ? <p className="border-t border-line px-4 py-2 text-xs text-warn">Oldest queued run has waited <TimeAgo date={stats.oldest_queued} bare />.</p> : null}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Storage">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
            {(
              [
                ["Database", stats?.db_size ?? "—"],
                ["Runs kept", stats?.total_runs ?? 0],
                ["Workflows", stats?.workflows ?? 0],
                ["Apps", stats?.apps ?? 0],
                ["Users", stats?.users ?? 0],
                ["Variables", stats?.variables ?? 0],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-b border-line pb-1.5">
                <dt className="text-muted">{label}</dt>
                <dd className="font-mono">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <Section title="Run retention" description={settings.runRetentionDays > 0 ? `Runs older than ${settings.runRetentionDays} days are pruned hourly. Change this under General.` : "Retention is off, so every run is kept. Set it under General."}>
          <form action={pruneRunsNow} className="flex items-center justify-between gap-3">
            <input type="hidden" name="days" value={settings.runRetentionDays} />
            <span className="hint">Remove expired runs now instead of waiting for the worker.</span>
            <ConfirmButton message={`Delete runs older than ${settings.runRetentionDays} days?`} className="btn btn-sm">
              Prune now
            </ConfirmButton>
          </form>
        </Section>
      </div>

      <Section title="Environment" flush>
        <ul>
          {checks.map(([name, ok, hint]) => (
            <li key={name} className="grid grid-cols-[5rem_minmax(8rem,16rem)_minmax(0,1fr)] items-center gap-3 border-b border-line px-4 py-2 text-xs last:border-b-0">
              <Pill tone={ok ? "ok" : "warn"}>{ok ? "ok" : "check"}</Pill>
              <code className="font-mono">{name}</code>
              <span className="text-muted">{hint}</span>
            </li>
          ))}
          <li className="grid grid-cols-[5rem_minmax(8rem,16rem)_minmax(0,1fr)] items-center gap-3 px-4 py-2 text-xs">
            <Pill>info</Pill>
            <code className="font-mono">runtime</code>
            <span className="font-mono text-muted">Node {process.versions.node}</span>
          </li>
        </ul>
      </Section>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className={`mt-1 font-mono text-xl font-medium ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}
