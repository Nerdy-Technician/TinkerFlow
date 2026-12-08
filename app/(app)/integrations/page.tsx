import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { AppLibrary } from "@/components/app-library";
import { EmptyState, Icon, PageBody, PageHeader } from "@/components/ui";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { appIconSrc } from "@/lib/icons/src";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";
import { catalog, findCatalogApp } from "@/lib/store/catalog";

export default async function IntegrationsPage() {
  const user = await currentUser();
  const rows = await getDb()
    .select({
      id: integrations.id,
      name: integrations.name,
      baseUrl: integrations.baseUrl,
      authType: integrations.authType,
      iconUrl: integrations.iconUrl,
      hasUpload: sql<boolean>`${integrations.iconBytes} is not null`,
      hasSecret: sql<boolean>`${integrations.secretCiphertext} is not null`,
      actionCount: sql<number>`(select count(*)::int from operations o where o.integration_id = "integrations"."id" and not o.hidden)`,
      workflowCount: sql<number>`(select count(distinct s.workflow_id)::int from workflow_steps s join operations o on o.id = s.operation_id where o.integration_id = "integrations"."id")`,
      credentialCount: sql<number>`(select count(*)::int from credentials c where c.integration_id = "integrations"."id")`,
      catalogSlug: integrations.catalogSlug,
    })
    .from(integrations)
    .orderBy(desc(integrations.createdAt));

  const uploadButton = hasRole(user.role, "editor") ? (
    <>
      <Link href="/integrations/mail" className="btn">
        Mail and webhooks
      </Link>
      <Link href="/integrations/new" className="btn">
        <Icon name="upload" className="h-3.5 w-3.5" />
        Upload a spec
      </Link>
      <Link href="/integrations/store" className="btn btn-primary">
        <Icon name="apps" className="h-3.5 w-3.5" />
        App store
      </Link>
    </>
  ) : (
    <>
      <Link href="/integrations/mail" className="btn">
        Mail and webhooks
      </Link>
      <Link href="/integrations/store" className="btn">
        App store
      </Link>
    </>
  );

  return (
    <>
      <PageHeader title="Integrations" description="Connected apps. Each one keeps its base URL, credential, and actions." actions={uploadButton} />
      <PageBody>
        {rows.length === 0 ? (
          <EmptyState title="No integrations yet" action={uploadButton}>
            Install one of {catalog.length} self-hosted apps from the store, or upload any OpenAPI 3 or Swagger 2 file. Each operation becomes a step.
          </EmptyState>
        ) : (
          <AppLibrary
            apps={rows.map((integration) => ({
              id: integration.id,
              name: integration.name,
              baseUrl: integration.baseUrl,
              authType: integration.authType,
              hasSecret: integration.hasSecret,
              actionCount: integration.actionCount,
              workflowCount: integration.workflowCount,
              credentialCount: integration.credentialCount,
              authOptional: integration.catalogSlug ? findCatalogApp(integration.catalogSlug)?.authOptional === true : false,
              iconSrc: appIconSrc({
                id: integration.id,
                iconUrl: integration.iconUrl,
                hasUpload: integration.hasUpload,
              }),
            }))}
          />
        )}
      </PageBody>
    </>
  );
}
