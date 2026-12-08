import { asc } from "drizzle-orm";
import { Avatar } from "@/components/avatar";
import { ConfirmButton } from "@/components/confirm-button";
import { Notices, Pill, Section, timeAgo } from "@/components/ui";
import { createUser, deleteUser, resetUserPassword, setUserDisabled, setUserRole } from "@/lib/actions/admin";
import { resetTwoFactor } from "@/lib/actions/two-factor";
import { profileImage } from "@/lib/auth/avatar";
import { asRole, roleDescriptions, roleLabels, roles } from "@/lib/auth/roles";
import { requireAdminPage } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

const sourceLabels: Record<string, string> = { local: "local", ldap: "ldap", oidc: "oidc", external: "sso" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const me = await requireAdminPage();
  const { error, notice } = await searchParams;
  const rows = await getDb().select().from(users).orderBy(asc(users.createdAt));
  const active = rows.filter((row) => !row.disabledAt).length;

  return (
    <>
      <Notices error={error} notice={notice} />
      <form action={createUser}>
        <Section
          title="Add a user"
          description="Leave the password empty for people who sign in through LDAP or OIDC. Their account is matched by email."
          footer={
            <button type="submit" className="btn btn-primary btn-sm">
              Add user
            </button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9rem_minmax(0,1fr)]">
            <div className="grid gap-1.5">
              <label htmlFor="new-email" className="label">
                Email
              </label>
              <input id="new-email" name="email" type="email" required className="field" placeholder="tech@example.com" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="new-name" className="label">
                Name
              </label>
              <input id="new-name" name="name" className="field" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="new-role" className="label">
                Role
              </label>
              <select id="new-role" name="role" defaultValue="editor" className="field">
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {roleLabels[role]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="new-password" className="label">
                Password
              </label>
              <input id="new-password" name="password" type="password" autoComplete="new-password" minLength={10} className="field" placeholder="Optional" />
            </div>
          </div>
        </Section>
      </form>

      <Section title="Roles" flush>
        <dl className="grid sm:grid-cols-4">
          {roles.map((role) => (
            <div key={role} className="border-line px-4 py-3 not-last:border-b sm:not-last:border-r sm:not-last:border-b-0">
              <dt className="text-[13px] font-medium">{roleLabels[role]}</dt>
              <dd className="hint mt-0.5">{roleDescriptions[role]}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Users" description={`${rows.length} total, ${active} active`} flush>
        <div className="grid grid-cols-[minmax(0,1fr)_9.5rem_6rem_7rem_5.5rem] gap-3 border-b border-line bg-sunken/60 px-4 py-1.5">
          <span className="eyebrow">User</span>
          <span className="eyebrow">Role</span>
          <span className="eyebrow">Status</span>
          <span className="eyebrow">Last sign-in</span>
          <span />
        </div>
        <ul>
          {rows.map((row) => {
            const self = row.id === me.id;
            const disabled = Boolean(row.disabledAt);
            return (
              <li key={row.id} className={`grid grid-cols-[minmax(0,1fr)_9.5rem_6rem_7rem_5.5rem] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 ${disabled ? "opacity-60" : ""}`}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    src={profileImage({ id: row.id, email: row.email, avatarUrl: row.avatarUrl, hasUpload: Boolean(row.avatarBytes) })}
                    name={row.name || row.email}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 truncate text-[13px] font-medium">
                      {row.name || row.email}
                      {self ? <Pill tone="ember">you</Pill> : null}
                    </span>
                    <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                      {row.name ? row.email : null}
                      <Pill>{sourceLabels[row.authSource] ?? row.authSource}</Pill>
                      {row.passwordHash && row.authSource !== "local" ? <Pill>+password</Pill> : null}
                    </span>
                  </span>
                </div>
                <form action={setUserRole} className="flex items-center gap-1">
                  <input type="hidden" name="id" value={row.id} />
                  <select name="role" defaultValue={asRole(row.role)} aria-label={`Role for ${row.email}`} className="field !h-7 !px-1.5 !text-xs">
                    {roles.map((role) => (
                      <option key={role} value={role}>
                        {roleLabels[role]}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="btn btn-ghost btn-sm !px-1.5" title="Save role">
                    ✓<span className="sr-only">Save role</span>
                  </button>
                </form>
                <span>{disabled ? <Pill tone="bad">disabled</Pill> : <Pill tone="ok">active</Pill>}</span>
                <span className="text-xs text-muted" title={row.lastLoginAt?.toLocaleString()}>
                  {row.lastLoginAt ? timeAgo(row.lastLoginAt) : "never"}
                </span>
                <details className="group relative justify-self-end">
                  <summary className="btn btn-sm cursor-pointer list-none">Manage</summary>
                  <div className="absolute right-0 z-20 mt-1 grid w-72 gap-3 rounded-lg border border-line bg-surface p-3 shadow-lg">
                    <form action={resetUserPassword} className="grid gap-1.5">
                      <input type="hidden" name="id" value={row.id} />
                      <label htmlFor={`pw-${row.id}`} className="label">
                        Set a new password
                      </label>
                      <div className="flex gap-1.5">
                        <input id={`pw-${row.id}`} name="password" type="password" autoComplete="new-password" minLength={10} required className="field" />
                        <button type="submit" className="btn btn-sm">
                          Set
                        </button>
                      </div>
                      <p className="hint">Gives SSO users a local password too.</p>
                    </form>
                    {row.totpEnabledAt ? (
                      <form action={resetTwoFactor} className="flex items-center justify-between gap-2 border-t border-line pt-3">
                        <input type="hidden" name="userId" value={row.id} />
                        <span className="hint">Two-factor is on.</span>
                        <button type="submit" className="btn btn-sm">
                          Reset 2FA
                        </button>
                      </form>
                    ) : null}
                    {self ? (
                      <p className="hint border-t border-line pt-3">You can&apos;t disable or delete your own account.</p>
                    ) : (
                      <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                        <form action={setUserDisabled}>
                          <input type="hidden" name="id" value={row.id} />
                          <input type="hidden" name="disable" value={disabled ? "0" : "1"} />
                          <button type="submit" className="btn btn-sm">
                            {disabled ? "Enable" : "Disable"}
                          </button>
                        </form>
                        <form action={deleteUser}>
                          <input type="hidden" name="id" value={row.id} />
                          <ConfirmButton message={`Delete ${row.email}? Their audit history stays.`} className="btn btn-danger btn-sm">
                            Delete
                          </ConfirmButton>
                        </form>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
