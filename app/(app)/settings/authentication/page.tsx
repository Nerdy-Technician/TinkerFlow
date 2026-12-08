import { Notices, Pill, Section } from "@/components/ui";
import { saveAuthSettings, saveConnectionSettings } from "@/lib/actions/admin";
import { ldapSettings } from "@/lib/auth/ldap";
import { isOidcConfigured } from "@/lib/auth/login";
import { roleLabels, roles } from "@/lib/auth/roles";
import { requireAdminPage } from "@/lib/auth/session";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

export default async function AuthenticationPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  await requireAdminPage();
  const { error, notice } = await searchParams;
  const settings = await getSettings();
  const ldap = ldapSettings();
  const oidc = isOidcConfigured({
    AUTH_OIDC_ISSUER: process.env.AUTH_OIDC_ISSUER || settings.oidcIssuer,
    AUTH_OIDC_CLIENT_ID: process.env.AUTH_OIDC_CLIENT_ID || settings.oidcClientId,
    AUTH_OIDC_CLIENT_SECRET: process.env.AUTH_OIDC_CLIENT_SECRET || (settings.oidcClientSecretCiphertext ? "set" : ""),
  });
  const origin = resolvePublicUrl(settings.publicUrl);
  const oidcIssuer = process.env.AUTH_OIDC_ISSUER || settings.oidcIssuer;
  const oidcClientId = process.env.AUTH_OIDC_CLIENT_ID || settings.oidcClientId;

  return (
    <>
      <Notices error={error} notice={notice} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Method
          title="Local accounts"
          on={settings.allowLocalSignIn}
          onLabel="allowed"
          offLabel="admins only"
          rows={[
            ["Passwords", "argon2id"],
            ["Managed in", "Users"],
          ]}
        />
        <Method
          title="LDAP / Active Directory"
          on={Boolean(ldap)}
          rows={
            ldap
              ? [
                  ["Server", ldap.url],
                  ["Search base", ldap.searchBase],
                  ["Bind DN", ldap.bindDn || "anonymous"],
                  ["TLS verify", ldap.rejectUnauthorized ? "on" : "off"],
                ]
              : [["Turn on", settings.ldapUrl ? "Saved here. Restart to apply." : "Set LDAP_URL and LDAP_SEARCH_BASE, or the form below."]]
          }
        />
        <Method
          title="OpenID Connect"
          on={oidc}
          rows={
            oidc
              ? [
                  ["Issuer", oidcIssuer],
                  ["Client id", oidcClientId],
                  ["Redirect URI", `${origin}/api/auth/callback/oidc`],
                ]
              : [
                  ["Turn on", "Set AUTH_OIDC_* or the form below, then restart."],
                  ["Redirect URI", `${origin}/api/auth/callback/oidc`],
                ]
          }
        />
      </div>
      <p className="hint">Environment values win when they are set. Otherwise TinkerFlow uses what you save here. Secrets are sealed. Restart after changing a sign-in connection. DATABASE_URL, AUTH_SECRET, and CREDENTIALS_KEY stay in the environment because they unlock the database.</p>
      <form action={saveConnectionSettings}>
        <Section
          title="Sign-in connections"
          description="Use these when the same values are not already in the environment."
          footer={
            <button type="submit" className="btn btn-primary btn-sm">
              Save connections
            </button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="oidc-issuer" className="label">OIDC issuer</label>
              <input id="oidc-issuer" name="oidcIssuer" defaultValue={settings.oidcIssuer} placeholder="https://login.example.com" className="field font-mono" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="oidc-client" className="label">OIDC client id</label>
              <input id="oidc-client" name="oidcClientId" defaultValue={settings.oidcClientId} className="field font-mono" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="oidc-secret" className="label">OIDC client secret</label>
              <input id="oidc-secret" name="oidcClientSecret" type="password" placeholder={settings.oidcClientSecretCiphertext ? "Saved. Leave blank to keep it." : "Paste once"} className="field" autoComplete="new-password" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="ldap-url" className="label">LDAP URL</label>
              <input id="ldap-url" name="ldapUrl" defaultValue={settings.ldapUrl} placeholder="ldaps://dc.example.com" className="field font-mono" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="ldap-base" className="label">LDAP search base</label>
              <input id="ldap-base" name="ldapSearchBase" defaultValue={settings.ldapSearchBase} className="field font-mono" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="ldap-bind" className="label">LDAP bind DN</label>
              <input id="ldap-bind" name="ldapBindDn" defaultValue={settings.ldapBindDn} className="field font-mono" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="ldap-password" className="label">LDAP bind password</label>
              <input id="ldap-password" name="ldapBindPassword" type="password" placeholder={settings.ldapBindPasswordCiphertext ? "Saved. Leave blank to keep it." : "Paste once"} className="field" autoComplete="new-password" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="ldap-filter" className="label">LDAP user filter</label>
              <input id="ldap-filter" name="ldapUserFilter" defaultValue={settings.ldapUserFilter} placeholder="(|(mail={{username}})(uid={{username}}))" className="field font-mono" />
            </div>
          </div>
        </Section>
      </form>

      <form action={saveAuthSettings}>
        <Section
          title="Sign-in policy"
          description="Who can get in, and what new directory or SSO users can do."
          footer={
            <button type="submit" className="btn btn-primary btn-sm">
              Save policy
            </button>
          }
        >
          <Toggle
            id="allow-local"
            name="allowLocalSignIn"
            checked={settings.allowLocalSignIn}
            label="Allow local password sign-in for everyone"
            hint="When off, only admins can use a local password. Keep one local admin as a way back in if SSO breaks."
          />
          <Toggle
            id="block-local-admins"
            name="blockLocalAdmins"
            checked={settings.blockLocalAdmins}
            label="Admins must sign in through LDAP or OIDC too"
            hint="Local passwords stop working for everyone. If SSO breaks, start the web process with TINKERFLOW_BREAK_GLASS=1 to let local admins back in."
          />
          <Toggle
            id="require-2fa"
            name="requireTwoFactor"
            checked={settings.requireTwoFactor}
            label="Require two-factor for local accounts"
            hint="Anyone signing in with a local password has to set up an authenticator app before they can use anything else."
          />
          <Toggle
            id="approvals-sign-in"
            name="approvalsNeedSignIn"
            checked={settings.approvalsNeedSignIn}
            label="Approvals need a signed-in approver"
            hint="Approval links ask the approver to sign in, and the person who started a run can't approve it. When off, anyone with the link can decide."
          />
          <Toggle
            id="auto-create"
            name="externalAutoCreate"
            checked={settings.externalAutoCreate}
            label="Create accounts on first LDAP or OIDC sign-in"
            hint="When off, an admin has to add people under Users before they can sign in."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="default-role" className="label">
                Role for new directory and SSO users
              </label>
              <select id="default-role" name="externalDefaultRole" defaultValue={settings.externalDefaultRole} className="field">
                {roles
                  .filter((role) => role !== "admin")
                  .map((role) => (
                    <option key={role} value={role}>
                      {roleLabels[role]}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="domains" className="label">
                Allowed email domains
              </label>
              <input id="domains" name="allowedEmailDomains" defaultValue={settings.allowedEmailDomains.join(", ")} placeholder="example.com, corp.example.com" className="field font-mono" />
              <p className="hint">Limits who gets an account on first sign-in. Empty allows any domain.</p>
            </div>
          </div>
        </Section>
      </form>
    </>
  );
}

function Method({ title, on, rows, onLabel = "active", offLabel = "not configured" }: { title: string; on: boolean; rows: [string, string][]; onLabel?: string; offLabel?: string }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">{title}</h2>
        <Pill tone={on ? "ok" : "muted"}>{on ? onLabel : offLabel}</Pill>
      </div>
      <dl className="grid gap-2 p-4 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-0.5">
            <dt className="text-muted">{label}</dt>
            <dd className="font-mono break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Toggle({ id, name, checked, label, hint }: { id: string; name: string; checked: boolean; label: string; hint: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} name={name} type="checkbox" defaultChecked={checked} className="mt-0.5 accent-[var(--ember)]" />
      <label htmlFor={id} className="text-[13px]">
        {label}
        <span className="hint block">{hint}</span>
      </label>
    </div>
  );
}
