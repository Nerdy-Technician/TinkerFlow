import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditMailForm } from "@/components/mail-forms";
import { ActionList } from "@/components/action-list";
import { ExtraCredentials } from "@/components/extra-credentials";
import { ConnectionTest } from "@/components/connection-test";
import { AppDangerZone } from "@/components/app-danger-zone";
import { AppMark } from "@/components/app-mark";
import { CredentialForm } from "@/components/credential-form";
import { IconPicker } from "@/components/icon-picker";
import { PageBody, PageHeader } from "@/components/ui";
import { deleteIntegration, replaceSpec, testAppConnection, updateCredential, updateIntegration } from "@/lib/actions/integrations";
import { hasRole } from "@/lib/auth/roles";
import { getScope } from "@/lib/auth/scope";
import { currentUser } from "@/lib/auth/session";
import { appIconSrc } from "@/lib/icons/src";
import { openSecret, type AuthConfig } from "@/lib/credentials/store";
import { authLabels } from "@/lib/credentials/labels";
import { oauthCallbackUrl } from "@/lib/oauth/cookie";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";
import { getDb } from "@/lib/db/client";
import { credentials, integrations, operations, tenants } from "@/lib/db/schema";
import { mailApp } from "@/lib/relays/catalog";

export default async function IntegrationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const user = await currentUser();
  const canEdit = hasRole(user.role, "editor");
  const { id } = await params;
  const { error, notice } = await searchParams;
  const db = getDb();
  const [integration] = await db.select().from(integrations).where(eq(integrations.id, id));
  if (!integration) notFound();
  const rows = await db.select().from(operations).where(eq(operations.integrationId, id)).orderBy(desc(operations.featured), asc(operations.path), asc(operations.method));
  const scope = await getScope(user);
  const extra = await db
    .select({ id: credentials.id, name: credentials.name, authType: credentials.authType })
    .from(credentials)
    .where(and(eq(credentials.integrationId, id), scope.all ? undefined : scope.tenantIds.length > 0 ? inArray(credentials.tenantId, scope.tenantIds) : sql`false`));
  const tenantRows = await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(scope.all ? undefined : scope.tenantIds.length > 0 ? inArray(tenants.id, scope.tenantIds) : sql`false`);
  const config = (integration.authConfig ?? {}) as AuthConfig & {
    provider?: string;
    host?: string;
    port?: string | number;
    from?: string;
    secure?: boolean;
    allowPrivateNetwork?: boolean;
  };
  const iconSrc = appIconSrc({ id: integration.id, iconUrl: integration.iconUrl, hasUpload: Boolean(integration.iconBytes) });
  const mailPreset = integration.authType === "smtp" || integration.authType === "webhook" ? mailApp(String(config.provider ?? "")) : null;

  if (mailPreset) {
    return (
      <>
        <PageHeader
          back={{ href: "/integrations", label: "Integrations" }}
          lead={<AppMark src={iconSrc} name={integration.name} className="h-9 w-9" />}
          title={integration.name}
          description={
            <span className="font-mono">
              {integration.baseUrl} · {mailPreset.name}
            </span>
          }
        />
        <PageBody className="grid content-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
          {error ? <p className="notice notice-bad">{error}</p> : null}
          {notice ? <p className="notice notice-ok">{notice}</p> : null}
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">{mailPreset.kind === "smtp" ? "SMTP server" : "Webhook"}</h2>
            </div>
            <div className="p-4">
              {canEdit ? (
                <EditMailForm
                  id={integration.id}
                  name={integration.name}
                  preset={mailPreset}
                  host={String(config.host ?? mailPreset.host)}
                  port={Number(config.port) || mailPreset.port || 587}
                  username={config.username ?? mailPreset.username}
                  from={String(config.from ?? "")}
                  secure={Boolean(config.secure)}
                  allowPrivateNetwork={Boolean(config.allowPrivateNetwork)}
                />
              ) : (
                <p className="hint">Editors change this app. The password or URL is not shown.</p>
              )}
            </div>
          </section>
          <div className="grid gap-4">
            <p className="hint">
              <Link href={`/integrations/mail/${mailPreset.id}`} className="text-ember">
                Add another {mailPreset.name}
              </Link>
            </p>
            {canEdit ? <IconPicker id={integration.id} name={integration.name} iconSrc={iconSrc} /> : null}
            {canEdit ? (
              <AppDangerZone
                id={integration.id}
                name={integration.name}
                sourceUrl={null}
                allowPrivateNetwork={integration.allowPrivateNetwork}
                replaceAction={replaceSpec}
                deleteAction={deleteIntegration}
              />
            ) : null}
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        back={{ href: "/integrations", label: "Integrations" }}
        lead={<AppMark src={iconSrc} name={integration.name} className="h-9 w-9" />}
        title={integration.name}
        description={
          <span className="font-mono">
            {integration.baseUrl || "No base URL"} · {rows.filter((row) => !row.hidden).length} shown · {rows.length} in the spec · {authLabels[integration.authType] ?? integration.authType}
          </span>
        }
      />
      <PageBody className="grid content-start gap-4">
        {error ? <p className="notice notice-bad">{error}</p> : null}
        {notice ? <p className="notice notice-ok">{notice}</p> : null}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="grid gap-4">
            <form action={updateIntegration} className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Settings</h2>
                {canEdit ? (
                  <button className="btn btn-primary btn-sm" type="submit">
                    Save
                  </button>
                ) : (
                  <span className="font-mono text-[10.5px] text-muted uppercase">read only</span>
                )}
              </div>
              <fieldset disabled={!canEdit} className="grid gap-4 p-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={integration.id} />
                <div className="grid gap-1.5">
                  <label htmlFor="integration-name" className="label">
                    Name
                  </label>
                  <input id="integration-name" name="name" defaultValue={integration.name} className="field" />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="integration-base-url" className="label">
                    Base URL
                  </label>
                  <input id="integration-base-url" name="baseUrl" defaultValue={integration.baseUrl} placeholder="https://api.example.com" className="field font-mono" />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <label htmlFor="integration-description" className="label">
                    Description
                  </label>
                  <textarea id="integration-description" name="description" defaultValue={integration.description} rows={2} className="field" />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="integration-rate" className="label">
                    Requests per second
                  </label>
                  <input id="integration-rate" name="ratePerSecond" type="number" min={0} max={100} defaultValue={integration.ratePerSecond} className="field font-mono" />
                  <p className="hint">0 means no cap. A loop over many agents waits between calls to this app.</p>
                </div>
                <div className="flex items-start gap-2 sm:col-span-2">
                  <input id="integration-private" name="allowPrivateNetwork" type="checkbox" defaultChecked={integration.allowPrivateNetwork} className="mt-0.5 accent-[var(--ember)]" />
                  <label htmlFor="integration-private" className="text-[13px]">
                    Allow calls to private network addresses
                    <span className="hint block">For self-hosted APIs on your LAN. Link-local and cloud metadata addresses stay blocked.</span>
                  </label>
                </div>
              </fieldset>
            </form>
            <ActionList
              integrationId={integration.id}
              canEdit={canEdit}
              actions={rows.map((operation) => ({
                id: operation.id,
                method: operation.method,
                path: operation.path,
                summary: operation.summary,
                operationId: operation.operationId,
                hidden: operation.hidden,
                label: operation.label,
                description: operation.description,
                featured: operation.featured,
              }))}
            />
          </div>

          <div className="grid gap-4">
            <section className="panel scroll-mt-4" id="credentials">
              <div className="panel-head">
                <h2 className="panel-title">Credential</h2>
                <span className={`inline-flex items-center gap-1.5 text-xs ${integration.secretCiphertext || integration.authType === "none" ? "text-ok" : "text-warn"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${integration.secretCiphertext || integration.authType === "none" ? "bg-ok" : "bg-warn"}`} />
                  {integration.authType === "none" ? "Not needed" : integration.secretCiphertext ? "Saved" : "Missing"}
                </span>
              </div>
              {canEdit ? (
              <div className="p-4">
                <CredentialForm
                  id={integration.id}
                  authType={integration.authType}
                  header={config.header ?? ""}
                  username={config.username ?? ""}
                  tokenUrl={config.tokenUrl ?? ""}
                  clientId={config.clientId ?? ""}
                  scope={config.scope ?? ""}
                  audience={config.audience ?? ""}
                  authorizeUrl={config.authorizeUrl ?? ""}
                  redirectUri={oauthCallbackUrl(resolvePublicUrl((await getSettings()).publicUrl))}
                  connected={integration.authType === "oauth2_authorization_code" && Boolean(openSecret(integration.secretCiphertext).accessToken)}
                  hasSecret={Boolean(integration.secretCiphertext)}
                  action={updateCredential}
                />
              </div>
              ) : (
                <p className="hint p-4">Editors manage this credential. Secrets are never shown.</p>
              )}
            </section>
            {canEdit ? <ExtraCredentials integrationId={integration.id} credentials={extra} tenants={tenantRows} /> : null}
            {canEdit ? <ConnectionTest id={integration.id} action={testAppConnection} /> : null}
            {canEdit ? <IconPicker id={integration.id} name={integration.name} iconSrc={iconSrc} /> : null}
            {canEdit ? (
              <AppDangerZone
                id={integration.id}
                name={integration.name}
                sourceUrl={integration.specSourceUrl}
                allowPrivateNetwork={integration.allowPrivateNetwork}
                replaceAction={replaceSpec}
                deleteAction={deleteIntegration}
              />
            ) : null}
          </div>
        </div>
      </PageBody>
    </>
  );
}
