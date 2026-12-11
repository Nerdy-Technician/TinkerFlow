import { desc } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { FormsAppsExplainer } from "@/components/forms-apps-explainer";
import { EmptyState, Icon, Notices, PageBody, PageHeader } from "@/components/ui";
import { createPortal } from "@/lib/actions/portals";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { portals } from "@/lib/db/schema";
import { formAccessMode } from "@/lib/forms/access";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

const accessLabel = { public: "Anyone with the link", signed_in: "Signed in", tenant: "One tenant" } as const;

export default async function AppsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await currentUser();
  const settings = await getSettings();
  if (!settings.setupComplete) redirect("/setup");
  const { error, notice } = await searchParams;
  const canEdit = hasRole(user.role, "editor");
  const rows = await getDb().select().from(portals).orderBy(desc(portals.updatedAt));
  const origin = resolvePublicUrl(settings.publicUrl);
  const createButton = canEdit ? (
    <form action={createPortal}>
      <button type="submit" className="btn btn-primary">
        <Icon name="plus" className="h-3.5 w-3.5" />
        New app
      </button>
    </form>
  ) : null;

  return (
    <>
      <PageHeader title="Apps" description="A front door for clients. Put the forms they should use in one branded link." actions={createButton} />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        <FormsAppsExplainer current="apps" />
        {rows.length === 0 ? (
          <EmptyState title="No apps yet" action={createButton}>
            An app collects forms a client can open. Share one link, and choose whether it is public, signed in, or limited to a tenant.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((portal) => {
              const access = formAccessMode(portal.access);
              const count = Array.isArray(portal.formIds) ? portal.formIds.length : 0;
              return (
                <li key={portal.id} className="panel flex h-full flex-col hover:border-ember">
                  <Link href={`/apps/${portal.id}`} className="flex flex-1 flex-col gap-2 p-4">
                    <span className="text-sm font-semibold">{portal.name}</span>
                    <span className="text-[13px] text-muted">{portal.intro || "No introduction yet."}</span>
                    <span className="mt-auto text-[11px] text-muted">
                      {accessLabel[access]} · {count} {count === 1 ? "form" : "forms"}
                    </span>
                  </Link>
                  <span className="flex items-center gap-2 border-t border-line px-4 py-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">
                      {origin}/p/{portal.token}
                    </span>
                    <CopyButton text={`${origin}/p/${portal.token}`} label="Copy" className="btn btn-ghost btn-sm" />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </PageBody>
    </>
  );
}
