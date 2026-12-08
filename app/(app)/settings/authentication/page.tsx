import { AuthCheck, CopyValue } from "@/components/auth-check";
import { Notices, Section } from "@/components/ui";
import { saveAuthSettings, saveConnectionSettings } from "@/lib/actions/admin";
import { testLdapConnection, testOidcConnection } from "@/lib/actions/auth-test";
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
  const oidcOn = isOidcConfigured({
    AUTH_OIDC_ISSUER: process.env.AUTH_OIDC_ISSUER,
    AUTH_OIDC_CLIENT_ID: process.env.AUTH_OIDC_CLIENT_ID,
    AUTH_OIDC_CLIENT_SECRET: process.env.AUTH_OIDC_CLIENT_SECRET,
  });
  const redirectUri = `${resolvePublicUrl(settings.publicUrl)}/api/auth/callback/oidc`;
  const ldapSaved = Boolean(settings.ldapUrl && settings.ldapSearchBase);
  const oidcSaved = Boolean(settings.oidcIssuer && settings.oidcClientId && settings.oidcClientSecretCiphertext);

  return (
    <>
      <Notices error={error} notice={notice} />

      <Section title="How people sign in" description="Turn on the methods you use. Local passwords always work for admins unless you lock that down below.">
        <ul className="grid gap-2 sm:grid-cols-3">
          <MethodSummary href="#local" title="Local passwords" state={settings.blockLocalAdmins ? "off" : settings.allowLocalSignIn ? "on" : "partial"} detail={settings.blockLocalAdmins ? "Off for everyone" : settings.allowLocalSignIn ? `Everyone${settings.requireTwoFactor ? " · 2FA required" : ""}` : "Admins only"} />
          <MethodSummary href="#ldap" title="LDAP / Active Directory" state={ldap ? "on" : ldapSaved ? "pending" : "off"} detail={ldap ? ldap.url : ldapSaved ? "Saved · restart to turn on" : "Not set up"} />
          <MethodSummary href="#oidc" title="Single sign-on (OIDC)" state={oidcOn ? "on" : oidcSaved ? "pending" : "off"} detail={oidcOn ? (process.env.AUTH_OIDC_ISSUER ?? "") : oidcSaved ? "Saved · restart to turn on" : "Not set up"} />
        </ul>
      </Section>

      <form action={saveAuthSettings} id="local" className="scroll-mt-4">
        <input type="hidden" name="section" value="local" />
        <Section title="Local passwords" description="Accounts with a password stored in TinkerFlow (argon2id). Add and reset them under Users." footer={<SaveButton />}>
          <Toggle id="allow-local" name="allowLocalSignIn" checked={settings.allowLocalSignIn} label="Everyone can sign in with a password" hint="When off, only admins can use a password, so you keep a way in if SSO breaks." />
          <Toggle id="require-2fa" name="requireTwoFactor" checked={settings.requireTwoFactor} label="Require two-factor" hint="Anyone signing in with a password has to set up an authenticator app before they can do anything else." />
          <Toggle id="block-local-admins" name="blockLocalAdmins" checked={settings.blockLocalAdmins} label="Turn passwords off for admins too" hint="Only LDAP or SSO work. If that breaks, start TinkerFlow with TINKERFLOW_BREAK_GLASS=1 to let admins back in with a password." danger />
        </Section>
      </form>

      <form action={saveConnectionSettings} id="ldap" className="scroll-mt-4">
        <input type="hidden" name="section" value="ldap" />
        <Section
          title="LDAP / Active Directory"
          description="People sign in with their directory username and password. TinkerFlow finds them with a service account, then checks their password."
          actions={<StatePill state={ldap ? "on" : ldapSaved ? "pending" : "off"} />}
          footer={
            <>
              <AuthCheck action={testLdapConnection} />
              <SaveButton />
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="ldap-url" name="ldapUrl" label="Server" value={settings.ldapUrl || ldap?.url} placeholder="ldaps://dc.example.com" mono />
            <Field id="ldap-base" name="ldapSearchBase" label="Where to look for people" value={settings.ldapSearchBase || ldap?.searchBase} placeholder="ou=people,dc=example,dc=com" mono />
            <Field id="ldap-bind" name="ldapBindDn" label="Service account" value={settings.ldapBindDn || ldap?.bindDn} placeholder="cn=tinkerflow,ou=services,dc=example,dc=com" hint="Leave empty to search anonymously." mono />
            <Field id="ldap-password" name="ldapBindPassword" label="Service account password" password saved={Boolean(settings.ldapBindPasswordCiphertext || process.env.LDAP_BIND_PASSWORD)} />
            <div className="sm:col-span-2">
              <Field id="ldap-filter" name="ldapUserFilter" label="How to match a username" value={settings.ldapUserFilter} placeholder="(|(mail={{username}})(uid={{username}})(sAMAccountName={{username}}))" hint="{{username}} is what the person typed. The default matches email, uid, or sAMAccountName." mono />
            </div>
          </div>
        </Section>
      </form>

      <form action={saveConnectionSettings} id="oidc" className="scroll-mt-4">
        <input type="hidden" name="section" value="oidc" />
        <Section
          title="Single sign-on (OpenID Connect)"
          description="Authentik, Keycloak, Entra ID, Google, Okta and others. People get a “Sign in with SSO” button."
          actions={<StatePill state={oidcOn ? "on" : oidcSaved ? "pending" : "off"} />}
          footer={
            <>
              <AuthCheck action={testOidcConnection} />
              <SaveButton />
            </>
          }
        >
          <div className="grid gap-1.5">
            <span className="label">1. Register this redirect URI in your identity provider</span>
            <CopyValue value={redirectUri} />
            <p className="hint">It comes from the public URL under General. Change that first if this address is wrong.</p>
          </div>
          <span className="label">2. Paste what the provider gives you</span>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field id="oidc-issuer" name="oidcIssuer" label="Issuer URL" value={settings.oidcIssuer || process.env.AUTH_OIDC_ISSUER} placeholder="https://auth.example.com/application/o/tinkerflow/" mono />
            </div>
            <Field id="oidc-client" name="oidcClientId" label="Client ID" value={settings.oidcClientId || process.env.AUTH_OIDC_CLIENT_ID} mono />
            <Field id="oidc-secret" name="oidcClientSecret" label="Client secret" password saved={Boolean(settings.oidcClientSecretCiphertext || process.env.AUTH_OIDC_CLIENT_SECRET)} />
          </div>
        </Section>
      </form>

      <form action={saveAuthSettings} id="new-users" className="scroll-mt-4">
        <input type="hidden" name="section" value="newUsers" />
        <Section title="New LDAP and SSO users" description="What happens the first time someone signs in through LDAP or SSO." footer={<SaveButton />}>
          <Toggle id="auto-create" name="externalAutoCreate" checked={settings.externalAutoCreate} label="Create their account automatically" hint="When off, an admin adds people under Users before they can sign in." />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="default-role" className="label">
                Their role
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
              <p className="hint">Promote people to admin under Users.</p>
            </div>
            <Field id="domains" name="allowedEmailDomains" label="Only these email domains" value={settings.allowedEmailDomains.join(", ")} placeholder="example.com, corp.example.com" hint="Leave empty to allow any domain." />
          </div>
        </Section>
      </form>

      <form action={saveAuthSettings} id="approvals" className="scroll-mt-4">
        <input type="hidden" name="section" value="approvals" />
        <Section title="Approvals" description="Who can approve a workflow that's waiting at an Approval step." footer={<SaveButton />}>
          <Toggle id="approvals-sign-in" name="approvalsNeedSignIn" checked={settings.approvalsNeedSignIn} label="Approvers have to sign in" hint="The approval link asks for sign-in, and the person who started the run can't approve it. When off, anyone with the link can decide." />
        </Section>
      </form>

      <p className="hint">Values set in the environment (AUTH_OIDC_*, LDAP_*) are used first; what you save here fills in anything the environment leaves empty. Secrets are encrypted.</p>
    </>
  );
}

type State = "on" | "off" | "pending" | "partial";
const stateStyle: Record<State, { label: string; tone: string }> = {
  on: { label: "On", tone: "border-ok/40 bg-ok/10 text-ok" },
  partial: { label: "Admins only", tone: "border-warn/50 bg-warn/10 text-warn" },
  pending: { label: "Restart to turn on", tone: "border-warn/50 bg-warn/10 text-warn" },
  off: { label: "Off", tone: "border-line text-muted" },
};

function StatePill({ state }: { state: State }) {
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-[10.5px] whitespace-nowrap ${stateStyle[state].tone}`}>{stateStyle[state].label}</span>;
}

function MethodSummary({ href, title, state, detail }: { href: string; title: string; state: State; detail: string }) {
  return (
    <li>
      <a href={href} className="flex h-full flex-col gap-1 rounded-lg border border-line p-3 hover:border-line-strong">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium">{title}</span>
          <StatePill state={state} />
        </span>
        <span className="truncate font-mono text-[11.5px] text-muted" title={detail}>
          {detail}
        </span>
      </a>
    </li>
  );
}

function SaveButton() {
  return (
    <button type="submit" className="btn btn-primary btn-sm ml-auto">
      Save
    </button>
  );
}

function Field({ id, name, label, value, placeholder, hint, mono, password, saved }: { id: string; name: string; label: string; value?: string; placeholder?: string; hint?: string; mono?: boolean; password?: boolean; saved?: boolean }) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {password ? (
        <input id={id} name={name} type="password" autoComplete="new-password" placeholder={saved ? "Saved · leave blank to keep it" : "Paste it once"} className="field" />
      ) : (
        <input id={id} name={name} defaultValue={value ?? ""} placeholder={placeholder} className={`field ${mono ? "font-mono" : ""}`} />
      )}
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

function Toggle({ id, name, checked, label, hint, danger }: { id: string; name: string; checked: boolean; label: string; hint: string; danger?: boolean }) {
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} name={name} type="checkbox" defaultChecked={checked} className="mt-0.5 accent-[var(--ember)]" />
      <label htmlFor={id} className="text-[13px]">
        <span className={danger ? "text-bad" : undefined}>{label}</span>
        <span className="hint block">{hint}</span>
      </label>
    </div>
  );
}
