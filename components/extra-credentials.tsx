import { addCredential, deleteCredential } from "@/lib/actions/credentials";

export function ExtraCredentials({
  integrationId,
  credentials,
  tenants = [],
}: {
  integrationId: string;
  credentials: { id: string; name: string; authType: string }[];
  tenants?: { id: string; name: string }[];
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">More credentials</h2>
        <span className="font-mono text-xs text-muted">{credentials.length}</span>
      </div>
      <div className="grid gap-3 p-4">
        <p className="hint">The credential above is the default. Add another when the same app runs against more than one server. Pick it on a workflow step.</p>
        <ul className="grid gap-2">
          {credentials.map((credential) => (
            <li key={credential.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[13px]">
                {credential.name} <span className="text-muted">{credential.authType}</span>
              </span>
              <form action={deleteCredential}>
                <input type="hidden" name="id" value={credential.id} />
                <input type="hidden" name="integrationId" value={integrationId} />
                <button type="submit" className="btn btn-ghost btn-sm hover:!text-bad">
                  Delete
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addCredential} className="grid gap-2 border-t border-line pt-3">
          <input type="hidden" name="integrationId" value={integrationId} />
          <input name="name" required placeholder="Name, such as Customer A" aria-label="Credential name" className="field" />
          {tenants.length > 0 ? (
            <select name="tenantId" aria-label="Tenant" className="field" defaultValue="">
              <option value="">Any tenant</option>
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
          ) : null}
          <select name="authType" aria-label="Credential type" className="field" defaultValue="bearer">
            <option value="bearer">Bearer token</option>
            <option value="apiKey">API key</option>
            <option value="basic">Password</option>
            <option value="smtp">SMTP password</option>
            <option value="ssh">SSH private key</option>
            <option value="sql">Postgres connection string</option>
            <option value="ai">AI API key</option>
            <option value="imap">IMAP password</option>
          </select>
          <input name="host" placeholder="Host, for SMTP or SSH" aria-label="Host" className="field font-mono" />
          <input name="username" placeholder="Username or from address" aria-label="Username" className="field" />
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="allowPrivateNetwork" />
            Host is on a private network
          </label>
          <textarea name="secret" required placeholder="Token, password, private key, or connection string" aria-label="Secret" rows={3} className="field font-mono" />
          <button type="submit" className="btn btn-sm justify-self-end">
            Add credential
          </button>
        </form>
      </div>
    </section>
  );
}
