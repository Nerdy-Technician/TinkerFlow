import { headers } from "next/headers";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { AppSidebar } from "@/components/app-sidebar";
import { TwoFactor } from "@/components/two-factor";
import { WorkerStatus } from "@/components/worker-status";
import { Icon } from "@/components/ui";
import { signOut } from "@/lib/auth/config";
import { hasRole, roleLabels } from "@/lib/auth/roles";
import { currentUser, hasTwoFactor } from "@/lib/auth/session";
import { workerHealth } from "@/lib/runs/health";
import { getScope } from "@/lib/auth/scope";
import { countPendingTasks } from "@/lib/tasks/queries";
import { getSettings } from "@/lib/settings/store";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const { instanceName, setupComplete, requireTwoFactor } = await getSettings();
  const inSetup = (await headers()).get("x-pathname")?.startsWith("/setup") ?? false;
  const health = await workerHealth();
  const waiting = await countPendingTasks(await getScope(user));
  const healthHref = hasRole(user.role, "admin") ? "/settings/system" : "/runs";
  const mustEnrol = requireTwoFactor && user.authSource === "local" && user.hasPassword && !(await hasTwoFactor(user.id));

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <AppSidebar
        instanceName={instanceName}
        badges={{ "/tasks": waiting }}
        status={{ full: <WorkerStatus health={health} href={healthHref} />, compact: <WorkerStatus health={health} href={healthHref} compact /> }}
        account={
          <form
            className="flex items-center gap-2 [aside.w-14_&]:flex-col"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <Link href="/settings/account" title={`${user.email} · ${roleLabels[user.role]}`} className="flex min-w-0 flex-1 items-center gap-2 hover:text-nav-ink">
              <Avatar src={user.image} name={user.name || user.email} />
              <span className="min-w-0 flex-1 [aside.w-14_&]:hidden">
                <span className="block truncate text-xs text-nav-ink">{user.name || user.email}</span>
                <span className="block truncate text-[10.5px] text-nav-muted">{roleLabels[user.role]}</span>
              </span>
            </Link>
            <button type="submit" title="Sign out" className="rounded p-1 text-nav-muted hover:bg-white/10 hover:text-nav-ink">
              <Icon name="out" className="h-3.5 w-3.5" />
              <span className="sr-only">Sign out</span>
            </button>
          </form>
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {setupComplete || inSetup ? null : (
          <div className="flex items-center justify-between gap-3 border-b border-ember/30 bg-ember/10 px-4 py-2 text-[13px]">
            <span>Finish first-run setup to name this instance and add the first app.</span>
            <Link href="/setup" className="btn btn-sm">
              Continue setup
            </Link>
          </div>
        )}
        {health.state === "down" && setupComplete ? (
          <div className="flex items-center justify-between gap-3 border-b border-bad/30 bg-bad/10 px-4 py-2 text-[13px]">
            <span>
              {health.queued} run{health.queued === 1 ? " is" : "s are"} queued and no worker is online. Start one with <code className="font-mono text-xs">npm run worker</code> or the worker container.
            </span>
            {hasRole(user.role, "admin") ? (
              <Link href="/settings/system" className="btn btn-sm">
                Worker health
              </Link>
            ) : null}
          </div>
        ) : null}
        {mustEnrol ? (
          <div className="mx-auto w-full max-w-xl overflow-y-auto p-6">
            <TwoFactor userId={user.id} email={user.email} required />
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
