import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { SideNav } from "@/components/side-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { TwoFactor } from "@/components/two-factor";
import { Icon } from "@/components/ui";
import { signOut } from "@/lib/auth/config";
import { roleLabels } from "@/lib/auth/roles";
import { currentUser, hasTwoFactor } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings/store";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const { instanceName, setupComplete, requireTwoFactor } = await getSettings();
  const mustEnrol = requireTwoFactor && user.authSource === "local" && user.hasPassword && !(await hasTwoFactor(user.id));

  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <aside className="flex w-52 shrink-0 flex-col border-r border-nav-line bg-nav text-nav-ink">
        <Link href="/workflows" className="flex h-14 items-center gap-2.5 border-b border-nav-line px-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/wordmark-white.svg" alt="TinkerFlow" className="h-8 w-auto" />
        </Link>
        {instanceName !== "TinkerFlow" ? <p className="truncate px-3 pt-3 text-[11px] font-medium text-nav-muted">{instanceName}</p> : null}
        <div className="px-2 py-3">
          <SideNav />
        </div>
        <div className="mt-auto grid gap-3 border-t border-nav-line p-3">
          <ThemeToggle />
          <form
            className="flex items-center gap-2"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <Avatar src={user.image} name={user.name || user.email} />
            <Link href="/settings/account" className="min-w-0 flex-1 hover:text-nav-ink" title={user.email}>
              <span className="block truncate text-xs text-nav-ink">{user.name || user.email}</span>
              <span className="block truncate text-[10.5px] text-nav-muted">{roleLabels[user.role]}</span>
            </Link>
            <button type="submit" title="Sign out" className="rounded p-1 text-nav-muted hover:bg-white/10 hover:text-nav-ink">
              <Icon name="out" className="h-3.5 w-3.5" />
              <span className="sr-only">Sign out</span>
            </button>
          </form>
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {setupComplete ? null : (
          <div className="flex items-center justify-between gap-3 border-b border-ember/30 bg-ember/10 px-4 py-2 text-[13px]">
            <span>Finish first-run setup to name this instance and add the first app.</span>
            <Link href="/setup" className="btn btn-sm">
              Continue setup
            </Link>
          </div>
        )}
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
