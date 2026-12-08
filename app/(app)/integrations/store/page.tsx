import Link from "next/link";
import { isNotNull, sql } from "drizzle-orm";
import { AppStore } from "@/components/app-store";
import { Icon, PageBody, PageHeader } from "@/components/ui";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";
import { catalogIconUrl } from "@/lib/icons/validate";
import { catalog, categories } from "@/lib/store/catalog";

export default async function StorePage() {
  await currentUser();
  const installed = await getDb()
    .select({ slug: integrations.catalogSlug, count: sql<number>`count(*)::int` })
    .from(integrations)
    .where(isNotNull(integrations.catalogSlug))
    .groupBy(integrations.catalogSlug);
  const counts = new Map(installed.map((row) => [row.slug, row.count]));

  return (
    <>
      <PageHeader
        back={{ href: "/integrations", label: "Apps" }}
        title="App store"
        description="Packs for self-hosted apps and services. Pick one, point it at your server, and TinkerFlow imports its actions, with the important ones named and first."
        actions={
          <>
            <Link href="/integrations/store/custom" className="btn">
              <Icon name="search" className="h-3.5 w-3.5" />
              Find a spec on my server
            </Link>
            <Link href="/integrations/new" className="btn">
              <Icon name="upload" className="h-3.5 w-3.5" />
              Upload a file
            </Link>
          </>
        }
      />
      <PageBody>
        <AppStore
          categories={[...categories]}
          apps={catalog.map((app) => ({
            slug: app.slug,
            name: app.name,
            category: app.category,
            summary: app.summary,
            iconSrc: catalogIconUrl(app.icon.source, app.icon.slug, app.icon.format),
            source: app.spec.kind,
            audience: app.audience ?? ["homelab"],
            featured: Object.values(app.actions ?? {}).filter((action) => action.featured).length,
            installed: counts.get(app.slug) ?? 0,
            deprecated: app.deprecated,
          }))}
        />
      </PageBody>
    </>
  );
}
