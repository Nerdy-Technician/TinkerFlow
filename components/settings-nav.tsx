"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type SettingsLink = { href: string; label: string; group: string };

export function SettingsNav({ links }: { links: SettingsLink[] }) {
  const pathname = usePathname();
  const groups = [...new Set(links.map((link) => link.group))];
  return (
    <nav className="grid content-start gap-4" aria-label="Settings">
      {groups.map((group) => (
        <div key={group} className="grid gap-0.5">
          <p className="eyebrow px-2 pb-1">{group}</p>
          {links
            .filter((link) => link.group === group)
            .map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-8 items-center rounded-md px-2 text-[13px] ${active ? "bg-surface font-medium text-ink shadow-sm ring-1 ring-line" : "text-muted hover:bg-sunken hover:text-ink"}`}
                >
                  {link.label}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}
