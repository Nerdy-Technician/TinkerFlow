import { asc } from "drizzle-orm";
import { ConfirmButton } from "@/components/confirm-button";
import { Notices, Pill, Section, TimeAgo } from "@/components/ui";
import { deleteVariable, saveVariable } from "@/lib/actions/admin";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { variables } from "@/lib/db/schema";

export default async function VariablesPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await currentUser();
  const canEdit = hasRole(user.role, "editor");
  const { error, notice } = await searchParams;
  const rows = await getDb()
    .select({ id: variables.id, name: variables.name, description: variables.description, secret: variables.secret, value: variables.value, updatedAt: variables.updatedAt })
    .from(variables)
    .orderBy(asc(variables.name));

  return (
    <>
      <Notices error={error} notice={notice} />
      {canEdit ? (
        <form action={saveVariable}>
          <Section
            title="New variable"
            description={
              <>
                Shared values every workflow can read as <code className="font-mono text-ink">{"{{vars.name}}"}</code>. Secret values are encrypted, never shown again, and masked in run logs.
              </>
            }
            footer={
              <button type="submit" className="btn btn-primary btn-sm">
                Add variable
              </button>
            }
          >
            <VariableFields />
          </Section>
        </form>
      ) : null}

      <Section title="Variables" description={`${rows.length} defined`} flush>
        {rows.length === 0 ? <p className="p-4 text-[13px] text-muted">No variables yet.</p> : null}
        <ul>
          {rows.map((row) => (
            <li key={row.id} className="border-b border-line last:border-b-0">
              <div className="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_6rem_auto] items-center gap-3 px-4 py-2.5">
                <span className="min-w-0">
                  <code className="block truncate font-mono text-[13px] font-medium">{row.name}</code>
                  <span className="block truncate font-mono text-[11px] text-muted">{`{{vars.${row.name}}}`}</span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-mono text-xs">{row.secret ? <span className="tracking-widest text-muted">••••••••</span> : row.value || <span className="text-muted">empty</span>}</span>
                  {row.description ? <span className="block truncate text-xs text-muted">{row.description}</span> : null}
                </span>
                <span className="flex flex-col items-start gap-0.5">
                  {row.secret ? <Pill tone="warn">secret</Pill> : <Pill>plain</Pill>}
                  <span className="text-[11px] text-muted"><TimeAgo date={row.updatedAt} /></span>
                </span>
                {canEdit ? (
                  <details className="relative">
                    <summary className="btn btn-sm cursor-pointer list-none">Edit</summary>
                    <div className="absolute right-0 z-20 mt-1 w-[26rem] rounded-lg border border-line bg-surface shadow-lg">
                      <form action={saveVariable} className="grid gap-3 p-3">
                        <input type="hidden" name="id" value={row.id} />
                        <VariableFields prefix={row.id} name={row.name} description={row.description} secret={row.secret} value={row.secret ? "" : (row.value ?? "")} />
                        <div className="flex justify-end">
                          <button type="submit" className="btn btn-primary btn-sm">
                            Save
                          </button>
                        </div>
                      </form>
                      <form action={deleteVariable} className="flex items-center justify-between gap-2 border-t border-line p-3">
                        <input type="hidden" name="id" value={row.id} />
                        <span className="hint">Steps using it render it as empty.</span>
                        <ConfirmButton message={`Delete ${row.name}?`} className="btn btn-danger btn-sm">
                          Delete
                        </ConfirmButton>
                      </form>
                    </div>
                  </details>
                ) : (
                  <span />
                )}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function VariableFields({ prefix = "new", name = "", description = "", secret = false, value = "" }: { prefix?: string; name?: string; description?: string; secret?: boolean; value?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <label htmlFor={`${prefix}-var-name`} className="label">
          Name
        </label>
        <input id={`${prefix}-var-name`} name="name" defaultValue={name} required pattern="[A-Za-z_][A-Za-z0-9_]*" placeholder="psa_company_id" className="field font-mono" />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${prefix}-var-desc`} className="label">
          Description
        </label>
        <input id={`${prefix}-var-desc`} name="description" defaultValue={description} className="field" />
      </div>
      <div className="grid gap-1.5 sm:col-span-2">
        <label htmlFor={`${prefix}-var-value`} className="label">
          Value
        </label>
        <input id={`${prefix}-var-value`} name="value" defaultValue={value} type={secret ? "password" : "text"} autoComplete="off" placeholder={secret ? "Leave blank to keep the saved value" : ""} className="field font-mono" />
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <input id={`${prefix}-var-secret`} name="secret" type="checkbox" defaultChecked={secret} className="accent-[var(--ember)]" />
        <label htmlFor={`${prefix}-var-secret`} className="text-[13px]">
          Secret <span className="hint">encrypt, hide, and mask in run logs</span>
        </label>
      </div>
    </div>
  );
}
