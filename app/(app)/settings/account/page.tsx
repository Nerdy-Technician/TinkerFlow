import { eq } from "drizzle-orm";
import { ApiTokenList } from "@/components/api-token-list";
import { TwoFactor } from "@/components/two-factor";
import { Avatar } from "@/components/avatar";
import { Notices, Pill, Section } from "@/components/ui";
import { changePassword, clearAvatar, updateProfile, uploadAvatar } from "@/lib/actions/account";
import { roleDescriptions, roleLabels } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

const sourceLabels: Record<string, string> = { local: "Local account", ldap: "Directory (LDAP)", oidc: "Identity provider (OIDC)", external: "Directory or identity provider" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string; issued?: string }> }) {
  const user = await currentUser();
  const { error, notice, issued } = await searchParams;
  const [row] = await getDb().select({ createdAt: users.createdAt, lastLoginAt: users.lastLoginAt }).from(users).where(eq(users.id, user.id));

  return (
    <>
      <Notices error={error} notice={notice} />
      {user.authSource === "local" && user.hasPassword ? <TwoFactor userId={user.id} email={user.email} /> : null}
      <Section
        title="Picture"
        description="Your identity provider’s picture is used when it sends one. Otherwise this upload is used, then Gravatar."
      >
        <div className="flex flex-wrap items-center gap-4">
          <Avatar src={user.image} name={user.name || user.email} className="h-14 w-14 text-lg" />
          <form action={uploadAvatar} className="flex items-center gap-2">
            <input name="avatar" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Profile picture" required className="field max-w-64" />
            <button type="submit" className="btn btn-sm">
              Upload
            </button>
          </form>
          <form action={clearAvatar}>
            <button type="submit" className="btn btn-ghost btn-sm">
              Use Gravatar
            </button>
          </form>
        </div>
      </Section>

      <form action={updateProfile}>
        <Section
          title="Profile"
          description="How you appear in the audit log and to other users."
          footer={
            <button type="submit" className="btn btn-primary btn-sm">
              Save profile
            </button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="profile-name" className="label">
                Display name
              </label>
              <input id="profile-name" name="name" defaultValue={user.name ?? ""} placeholder="Ada Lovelace" className="field" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="profile-email" className="label">
                Email
              </label>
              <input id="profile-email" value={user.email} readOnly disabled className="field opacity-70" />
              <p className="hint">Your email is your sign-in name. An admin can change it.</p>
            </div>
          </div>
        </Section>
      </form>

      <Section title="Access" description="Your role is set by an admin.">
        <dl className="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="text-muted">Role</dt>
          <dd>
            <Pill tone={user.role === "admin" ? "ember" : "muted"}>{roleLabels[user.role]}</Pill>
            <span className="hint ml-2">{roleDescriptions[user.role]}</span>
          </dd>
          <dt className="text-muted">Signs in with</dt>
          <dd>{sourceLabels[user.authSource] ?? user.authSource}</dd>
          <dt className="text-muted">Member since</dt>
          <dd>{row?.createdAt.toLocaleDateString()}</dd>
          <dt className="text-muted">Last sign-in</dt>
          <dd>{row?.lastLoginAt ? row.lastLoginAt.toLocaleString() : "—"}</dd>
        </dl>
      </Section>

      {user.hasPassword ? (
        <form action={changePassword}>
          <Section
            title="Password"
            description="At least 10 characters. Other sessions keep working until they sign out."
            footer={
              <button type="submit" className="btn btn-primary btn-sm">
                Change password
              </button>
            }
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <label htmlFor="pw-current" className="label">
                  Current password
                </label>
                <input id="pw-current" name="current" type="password" autoComplete="current-password" required className="field" />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="pw-next" className="label">
                  New password
                </label>
                <input id="pw-next" name="next" type="password" autoComplete="new-password" minLength={10} required className="field" />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="pw-confirm" className="label">
                  Confirm new password
                </label>
                <input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required className="field" />
              </div>
            </div>
          </Section>
        </form>
      ) : (
        <Section title="Password" description="Your password is managed by your directory or identity provider." />
      )}

      <Section title="Appearance" description="Theme follows your system unless you pick one with the switch at the bottom of the sidebar. It is saved in this browser." />
      <ApiTokenList userId={user.id} issued={issued} />
    </>
  );
}
