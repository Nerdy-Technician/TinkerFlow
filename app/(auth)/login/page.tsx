import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { signIn } from "@/lib/auth/config";
import { safeFormNext } from "@/lib/forms/access";
import { hasAnyUser } from "@/lib/auth/first-run-db";
import { ldapSettings } from "@/lib/auth/ldap";
import { isOidcConfigured } from "@/lib/auth/login";
import { getSettings } from "@/lib/settings/store";

const refusals: Record<string, string> = {
  disabled: "This account is disabled. Ask an admin to turn it back on.",
  local_off: "Local sign-in is turned off. Use your directory or identity provider.",
  not_invited: "There is no account for you yet. Ask an admin to add you.",
  domain: "Your email domain is not allowed on this instance.",
  locked: "Too many failed sign-ins. Try again in 15 minutes.",
  totp_required: "Enter your email and password again, with the code from your authenticator app.",
  totp_wrong: "That code didn't work. Use the current code from your app, or a recovery code.",
  setup_first: "This instance isn't set up yet. Create the admin account first.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; code?: string; next?: string }>;
}) {
  // A fresh instance has nobody to sign in yet: the first-run wizard creates the admin.
  if (!(await hasAnyUser())) redirect("/first-run");
  const params = await searchParams;
  const next = safeFormNext(params.next);
  const settings = await getSettings();
  const refusal = refusals[params.code ?? ""] ?? refusals[params.error ?? ""];
  const ldap = ldapSettings() !== null;
  const oidc = isOidcConfigured({
    AUTH_OIDC_ISSUER: process.env.AUTH_OIDC_ISSUER,
    AUTH_OIDC_CLIENT_ID: process.env.AUTH_OIDC_CLIENT_ID,
    AUTH_OIDC_CLIENT_SECRET: process.env.AUTH_OIDC_CLIENT_SECRET,
  });

  return (
    <AuthShell>
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mt-1 text-[13px] text-muted">{settings.instanceName === "TinkerFlow" ? "Sign in to continue." : settings.instanceName}</p>
      <form
        className="mt-6 grid gap-4"
        action={async (formData) => {
          "use server";
          const login = formData.get("email");
          await signIn(ldap && formData.get("method") !== "local" ? "ldap" : "credentials", {
            email: login,
            username: login,
            password: formData.get("password"),
            code: formData.get("code") ?? "",
            redirectTo: next,
          });
        }}
      >
        {ldap ? (
          <fieldset className="segmented w-full">
            <legend className="sr-only">Sign-in method</legend>
            <input id="method-ldap" type="radio" name="method" value="ldap" defaultChecked className="peer/ldap sr-only" />
            <label htmlFor="method-ldap" className="flex-1 justify-center peer-checked/ldap:bg-surface peer-checked/ldap:text-ink peer-checked/ldap:shadow-sm">
              Directory
            </label>
            <input id="method-local" type="radio" name="method" value="local" className="peer/local sr-only" />
            <label htmlFor="method-local" className="flex-1 justify-center peer-checked/local:bg-surface peer-checked/local:text-ink peer-checked/local:shadow-sm">
              Local account
            </label>
          </fieldset>
        ) : null}
        <div className="grid gap-1.5">
          <label htmlFor="email" className="label">
            {ldap ? "Username or email" : "Email"}
          </label>
          <input id="email" name="email" type={ldap ? "text" : "email"} autoComplete="username" autoFocus required className="field !h-9" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="password" className="label">
            Password
          </label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="field !h-9" />
        </div>
        {params.code === "totp_required" || params.code === "totp_wrong" ? (
          <div className="grid gap-1.5">
            <label htmlFor="code" className="label">
              Authentication code
            </label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus className="field !h-9 font-mono" />
          </div>
        ) : null}
        {params.error ? <p className="notice notice-bad">{refusal ?? "Those sign-in details did not match."}</p> : null}
        <button className="btn btn-primary !h-9" type="submit">
          Sign in
        </button>
      </form>
      {oidc ? (
        <form
          className="mt-3"
          action={async () => {
            "use server";
            await signIn("oidc", { redirectTo: "/workflows" });
          }}
        >
          <div className="my-4 flex items-center gap-3 text-[11px] text-muted">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
          <button className="btn !h-9 w-full" type="submit">
            Sign in with your identity provider
          </button>
        </form>
      ) : null}
    </AuthShell>
  );
}
