import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { AppMark } from "@/components/app-mark";
import { StoreInstall } from "@/components/store-install";
import { Notices, PageBody, PageHeader, Pill, Section } from "@/components/ui";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { authLabels } from "@/lib/credentials/labels";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";
import { catalogIconUrl } from "@/lib/icons/validate";
import { findCatalogApp, publishedSpecUrl } from "@/lib/store/catalog";

export default async function StoreAppPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }) {
  const user = await currentUser();
  const { slug } = await params;
  const { error } = await searchParams;
  const canInstall = hasRole(user.role, "editor");

  if (slug === "custom") {
    return (
      <>
        <PageHeader back={{ href: "/integrations/store", label: "App store" }} title="Find a spec on my server" description="For apps that are not in the store. TinkerFlow tries the usual spec paths, or the one you give it." />
        <PageBody className="grid content-start gap-4">
          <Notices error={error} />
          <div className="max-w-2xl">
            <StoreInstall slug="custom" kind="custom" hostExample="https://app.example.com" canInstall={canInstall} />
          </div>
        </PageBody>
      </>
    );
  }

  const app = findCatalogApp(slug);
  if (!app) notFound();
  const installed = await getDb().select({ id: integrations.id, name: integrations.name, baseUrl: integrations.baseUrl }).from(integrations).where(eq(integrations.catalogSlug, app.slug));
  const iconSrc = catalogIconUrl(app.icon.source, app.icon.slug, app.icon.format);

  return (
    <>
      <PageHeader
        back={{ href: "/integrations/store", label: "App store" }}
        lead={<AppMark src={iconSrc} name={app.name} className="h-10 w-10" />}
        title={app.name}
        description={app.summary}
      />
      <PageBody className="grid content-start gap-4">
        <Notices error={error} />
        {app.deprecated ? <p className="notice notice-bad">{app.deprecated}</p> : null}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
          <div className="grid gap-4">
            <Section title="Where the spec comes from">
              {app.spec.kind === "published" ? (
                <div className="grid gap-1.5">
                  <Pill tone="ok">public spec</Pill>
                  <p className="code break-all !py-2">{publishedSpecUrl(app.spec)}</p>
                  <p className="hint">Checked and imported by TinkerFlow. No running copy needed to read it.{app.spec.version ? " The version is part of the address." : ""}</p>
                </div>
              ) : app.spec.kind === "inline" ? (
                <div className="grid gap-1.5">
                  <Pill tone="ok">curated by TinkerFlow</Pill>
                  <p className="hint">This app publishes no API spec, so the pack includes its own. Nothing is downloaded; TinkerFlow only checks that your server answers.</p>
                </div>
              ) : (
                <div className="grid gap-1.5">
                  <Pill tone="warn">served by your copy</Pill>
                  <ul className="grid gap-1">
                    {app.spec.paths.map((path) => (
                      <li key={path} className="code !py-1.5">
                        https://YOUR-HOST{path}
                      </li>
                    ))}
                  </ul>
                  <p className="hint">TinkerFlow tries these in order. Use Check to see which one your server answers.</p>
                </div>
              )}
              {app.notes?.length ? (
                <ul className="grid gap-1.5">
                  {app.notes.map((note) => (
                    <li key={note} className="hint flex gap-2">
                      <span className="text-ember">•</span>
                      {note}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Section>
            <Section title="Credential">
              <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
                <dt className="text-muted">Type</dt>
                <dd>{authLabels[app.auth.type] ?? app.auth.type}</dd>
                {app.auth.header ? (
                  <>
                    <dt className="text-muted">Header</dt>
                    <dd className="font-mono">{app.auth.header}</dd>
                  </>
                ) : null}
                <dt className="text-muted">Get one</dt>
                <dd className="text-muted">{app.auth.hint}</dd>
              </dl>
              <p className="hint">The app is set up with this auth type. You paste the secret on the app page after installing.</p>
            </Section>
            {installed.length > 0 ? (
              <Section title="Already installed" flush>
                <ul>
                  {installed.map((row) => (
                    <li key={row.id} className="border-b border-line last:border-b-0">
                      <Link href={`/integrations/${row.id}`} className="flex items-center justify-between gap-3 px-4 py-2 text-[13px] hover:bg-sunken/50">
                        <span className="font-medium">{row.name}</span>
                        <span className="truncate font-mono text-xs text-muted">{row.baseUrl}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
          </div>
          <StoreInstall
            slug={app.slug}
            kind={app.spec.kind}
            hostExample={app.hostExample}
            version={app.spec.kind === "published" ? app.spec.version : undefined}
            defaultHeader={app.auth.header}
            specNeedsAuth={app.spec.kind === "hosted" && app.spec.specNeedsAuth}
            cloud={app.cloud === true}
            canInstall={canInstall}
          />
        </div>
      </PageBody>
    </>
  );
}
