"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isEditorPath, SideNav } from "./side-nav";
import { ThemeToggle } from "./theme-toggle";

export function AppSidebar({ instanceName, account, status, badges = {} }: { instanceName: string; account: React.ReactNode; status?: { full: React.ReactNode; compact: React.ReactNode }; badges?: Record<string, number> }) {
  const compact = isEditorPath(usePathname());
  if (compact) {
    return (
      <aside className="flex w-14 shrink-0 flex-col items-center border-r border-nav-line bg-nav py-3 text-nav-ink">
        <Link href="/workflows" title="Workflows" className="mb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon.svg" alt="TinkerFlow" className="h-7 w-7" />
        </Link>
        <SideNav compact badges={badges} />
        <div className="mt-auto grid justify-items-center gap-2">
          {status?.compact}
          {account}
        </div>
      </aside>
    );
  }
  return (
    <aside className="flex w-52 shrink-0 flex-col border-r border-nav-line bg-nav text-nav-ink">
      <Link href="/workflows" className="flex h-14 items-center gap-2.5 border-b border-nav-line px-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-white.svg" alt="TinkerFlow" className="h-8 w-auto" />
      </Link>
      {instanceName !== "TinkerFlow" ? <p className="truncate px-3 pt-3 text-[11px] font-medium text-nav-muted">{instanceName}</p> : null}
      <div className="px-2 py-3">
        <SideNav badges={badges} />
      </div>
      <div className="mt-auto grid gap-3 border-t border-nav-line p-3">
        {status?.full}
        <ThemeToggle />
        {account}
      </div>
    </aside>
  );
}
