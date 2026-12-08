import { like } from "drizzle-orm";
import { MailCatalog } from "@/components/mail-catalog";
import { Notices, PageBody, PageHeader } from "@/components/ui";
import { promoteLooseMail } from "@/lib/actions/relays";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";
import { mailApps, mailIconSrc, mailSlug } from "@/lib/relays/catalog";

export default async function MailAppsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  await currentUser();
  await promoteLooseMail();
  const { error, notice } = await searchParams;
  const installed = await getDb()
    .select({ slug: integrations.catalogSlug })
    .from(integrations)
    .where(like(integrations.catalogSlug, "mail:%"));
  const counts = new Map<string, number>();
  for (const row of installed) counts.set(row.slug ?? "", (counts.get(row.slug ?? "") ?? 0) + 1);

  return (
    <>
      <PageHeader
        back={{ href: "/integrations", label: "Apps" }}
        title="Mail and webhooks"
        description="Each one is an app. Add SendGrid twice, or three Discord channels. The server is filled in. The password or webhook URL is sealed and is not shown again."
      />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} notice={notice} />
        <MailCatalog
          apps={mailApps.map((app) => ({
            id: app.id,
            kind: app.kind,
            name: app.name,
            server: app.server,
            hint: app.hint,
            iconSrc: mailIconSrc(app),
            installed: counts.get(mailSlug(app.id)) ?? 0,
            group: app.group,
            choice: app.choice,
          }))}
        />
      </PageBody>
    </>
  );
}
