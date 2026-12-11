import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { FormCatalog } from "@/components/form-catalog";
import { FormsAppsExplainer } from "@/components/forms-apps-explainer";
import { EmptyState, Icon, Notices, PageBody, PageHeader } from "@/components/ui";
import { createForm } from "@/lib/actions/forms";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { tenantMembers, workflows } from "@/lib/db/schema";
import { workflowVisible } from "@/lib/runs/pools";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";
import type { FormField } from "@/lib/workflows/types";

export default async function FormsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await currentUser();
  const settings = await getSettings();
  if (!settings.setupComplete) redirect("/setup");
  const { error, notice } = await searchParams;
  const canEdit = hasRole(user.role, "editor");
  const db = getDb();
  const memberships = hasRole(user.role, "admin") ? [] : (await db.select().from(tenantMembers).where(eq(tenantMembers.userId, user.id))).map((row) => row.tenantId);
  const rows = (await db.select().from(workflows).where(eq(workflows.triggerType, "form")).orderBy(desc(workflows.updatedAt))).filter((workflow) =>
    workflowVisible(workflow, memberships, hasRole(user.role, "admin")),
  );
  const origin = resolvePublicUrl(settings.publicUrl);
  const forms = rows.map((workflow) => {
    const fields = (Array.isArray(workflow.formFields) ? workflow.formFields : []) as FormField[];
    return {
      id: workflow.id,
      name: workflow.name,
      fields: fields.map((field) => field.label || field.key),
      href: `/workflows/${workflow.id}`,
      publicUrl: `${origin}/f/${workflow.webhookToken}`,
    };
  });
  const createButton = canEdit ? (
    <form action={createForm}>
      <button type="submit" className="btn btn-primary">
        <Icon name="plus" className="h-3.5 w-3.5" />
        New form
      </button>
    </form>
  ) : null;

  return (
    <>
      <PageHeader title="Forms" description="A form starts its workflow. The public link is what you send to a customer." actions={createButton} />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        <FormsAppsExplainer current="forms" />
        {forms.length === 0 ? (
          <EmptyState title="No forms yet" action={createButton}>
            New form makes a workflow with a form trigger. Add fields, including dropdowns filled from an app action, then share the link.
          </EmptyState>
        ) : (
          <FormCatalog forms={forms} />
        )}
      </PageBody>
    </>
  );
}
