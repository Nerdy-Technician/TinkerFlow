import { SettingsNav, type SettingsLink } from "@/components/settings-nav";
import { PageHeader } from "@/components/ui";
import { hasRole, roleLabels } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const links: SettingsLink[] = [
    { href: "/settings/account", label: "Account", group: "You" },
    { href: "/settings/variables", label: "Variables", group: "Workspace" },
  ];
  if (hasRole(user.role, "admin")) {
    links.push(
      { href: "/settings/general", label: "General", group: "Admin" },
      { href: "/settings/users", label: "Users", group: "Admin" },
      { href: "/settings/authentication", label: "Authentication", group: "Admin" },
      { href: "/settings/audit", label: "Audit log", group: "Admin" },
      { href: "/settings/system", label: "System", group: "Admin" },
      { href: "/settings/tokens", label: "Service tokens", group: "Admin" },
    );
  }

  return (
    <>
      <PageHeader title="Settings" description={`Signed in as ${user.email} · ${roleLabels[user.role]}`} />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="hidden w-48 shrink-0 overflow-auto border-r border-line p-3 md:block">
          <SettingsNav links={links} />
        </aside>
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-6">
          <div className="mx-auto grid max-w-4xl content-start gap-4">{children}</div>
        </div>
      </div>
    </>
  );
}
