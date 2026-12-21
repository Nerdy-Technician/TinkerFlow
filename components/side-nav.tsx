"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./ui";

const groups: { label: string; links: { href: string; label: string; icon: IconName }[] }[] = [
  {
    label: "Build",
    links: [
      { href: "/dashboard", label: "Dashboard", icon: "chart" },
      { href: "/tasks", label: "Tasks", icon: "stamp" },
      { href: "/workflows", label: "Workflows", icon: "flow" },
      { href: "/runs", label: "Runs", icon: "history" },
      { href: "/data", label: "Data store", icon: "database" },
    ],
  },
  {
    label: "Forms",
    links: [{ href: "/forms", label: "Forms", icon: "upload" }],
  },
  {
    label: "Apps",
    links: [{ href: "/apps", label: "Apps", icon: "apps" }],
  },
  {
    label: "Customers",
    links: [{ href: "/tenants", label: "Tenants", icon: "stamp" }],
  },
  {
    label: "Manage",
    links: [
      { href: "/integrations", label: "Integrations", icon: "plug" },
      { href: "/alerts", label: "Alert inbox", icon: "bolt" },
      { href: "/credentials", label: "Credentials", icon: "key" },
      { href: "/settings", label: "Settings", icon: "gear" },
    ],
  },
];

// The workflow editor takes the whole screen, so the app navigation shrinks to an icon rail there.
export function isEditorPath(pathname: string) {
  return /^\/workflows\/(?!$)[^/]+$/.test(pathname);
}

export function SideNav({ compact = false, badges = {} }: { compact?: boolean; badges?: Record<string, number> }) {
  const pathname = usePathname();
  if (compact) {
    return (
      <nav className="grid justify-items-center gap-1">
        {groups.flatMap((group) => group.links).map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              title={link.label}
              aria-label={link.label}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-9 w-9 items-center justify-center rounded-md ${active ? "bg-white/8 text-ember" : "text-nav-muted hover:bg-white/5 hover:text-nav-ink"}`}
            >
              <Icon name={link.icon} className="h-4 w-4" />
              {badges[link.href] ? <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-ember" aria-label={`${badges[link.href]} waiting`} /> : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="grid gap-4">
      {groups.map((group) => (
        <div key={group.label} className="grid gap-0.5">
          <p className="eyebrow px-2 pb-1.5 !text-nav-muted">{group.label}</p>
          {group.links.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] ${active ? "bg-white/8 font-medium text-nav-ink" : "text-nav-muted hover:bg-white/5 hover:text-nav-ink"}`}
          >
            {active ? <span className="absolute top-1.5 bottom-1.5 -left-2 w-0.5 rounded-r bg-ember" /> : null}
            <Icon name={link.icon} className={`h-4 w-4 ${active ? "text-ember" : ""}`} />
            {link.label}
            {badges[link.href] ? <span className="ml-auto rounded-full bg-ember px-1.5 font-mono text-[10px] leading-4 font-medium text-white">{badges[link.href]}</span> : null}
          </Link>
        );
          })}
        </div>
      ))}
    </nav>
  );
}
