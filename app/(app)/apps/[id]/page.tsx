import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { DeletePortalButton, PortalEditor } from "@/components/portal-editor";
import { Notices, PageBody, PageHeader } from "@/components/ui";
import { deletePortal, savePortal } from "@/lib/actions/portals";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { portals, tenantMembers, tenants, workflows } from "@/lib/db/schema";
import { formAccessMode } from "@/lib/forms/access";
import { workflowVisible } from "@/lib/runs/pools";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

export default async function AppPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const { error, notice } = await searchParams;
  const db = getDb();
  const [portal] = await db.select().from(portals).where(eq(portals.id, id));
  if (!portal) notFound();
  const canEdit = hasRole(user.role, "editor");
  const memberships = hasRole(user.role, "admin") ? [] : (await db.select().from(tenantMembers).where(eq(tenantMembers.userId, user.id))).map((row) => row.tenantId);
  const forms = (await db.select().from(workflows).where(eq(workflows.triggerType, "form"))).filter((workflow) => workflowVisible(workflow, memberships, hasRole(user.role, "admin")));
  const tenantRows = await db.select({ id: tenants.id, name: tenants.name }).from(tenants);
  const origin = resolvePublicUrl((await getSettings()).publicUrl);
  const formIds = Array.isArray(portal.formIds) ? portal.formIds.map(String) : [];

  return (
    <>
      <PageHeader
        back={{ href: "/apps", label: "Apps" }}
        title={portal.name}
        description="The link is what a client opens. The forms on it are the requests they can start."
        actions={canEdit ? <DeletePortalButton id={portal.id} name={portal.name} action={deletePortal} /> : null}
      />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        {canEdit ? (
          <PortalEditor
            id={portal.id}
            name={portal.name}
            intro={portal.intro}
            access={formAccessMode(portal.access)}
            tenantId={portal.tenantId ?? ""}
            accent={portal.accent}
            formIds={formIds}
            forms={forms.map((form) => ({ id: form.id, name: form.name }))}
            tenants={tenantRows}
            publishedUrl={`${origin}/p/${portal.token}`}
            saveAction={savePortal}
          />
        ) : (
          <p className="hint">Editors change this app.</p>
        )}
      </PageBody>
    </>
  );
}
