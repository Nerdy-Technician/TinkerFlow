import { desc, eq, inArray, isNull } from "drizzle-orm";
import { Section } from "@/components/ui";
import { createApiToken, deleteApiToken } from "@/lib/actions/tokens";
import { getDb } from "@/lib/db/client";
import { apiTokens, tenantMembers, tenants } from "@/lib/db/schema";

const scopeLabels: Record<string, string> = { read: "read only", run: "read and run", admin: "full" };

export async function ApiTokenList({ userId, issued }: { userId: string | null; issued?: string }) {
  const rows = userId
    ? await getDb().select().from(apiTokens).where(eq(apiTokens.userId, userId)).orderBy(desc(apiTokens.createdAt))
    : await getDb().select().from(apiTokens).where(isNull(apiTokens.userId)).orderBy(desc(apiTokens.createdAt));
  const memberships = userId ? await getDb().select({ tenantId: tenantMembers.tenantId }).from(tenantMembers).where(eq(tenantMembers.userId, userId)) : [];
  const tenantRows = await getDb()
    .select({ id: tenants.id, name: tenants.name })
    .from(tenants)
    .where(memberships.length > 0 ? inArray(tenants.id, memberships.map((row) => row.tenantId)) : undefined);
  const tenantName = new Map(tenantRows.map((row) => [row.id, row.name]));

  return (
    <Section
      title={userId ? "API tokens" : "Service tokens"}
      description="Send Authorization: Bearer tf_… to list workflows, start runs, or import a workflow JSON file. The secret is shown once."
    >
      {issued ? (
        <p className="notice notice-ok mb-3 font-mono text-xs break-all">Copy this token now. It will not be shown again. {issued}</p>
      ) : null}
      <ul className="mb-3 grid gap-2">
        {rows.map((token) => (
          <li key={token.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {token.name} <span className="font-mono text-xs text-muted">{token.prefix}…</span>
              <span className="ml-2 text-xs text-muted">
                {scopeLabels[token.scope] ?? token.scope}
                {token.tenantId ? ` · ${tenantName.get(token.tenantId) ?? "a tenant"}` : ""}
                {token.expiresAt ? ` · expires ${token.expiresAt.toLocaleDateString()}` : " · no expiry"}
              </span>
            </span>
            <form action={deleteApiToken}>
              <input type="hidden" name="id" value={token.id} />
              {userId ? null : <input type="hidden" name="service" value="on" />}
              <button type="submit" className="btn btn-ghost btn-sm">
                Revoke
              </button>
            </form>
          </li>
        ))}
      </ul>
      <form action={createApiToken} className="flex flex-wrap gap-2">
        {userId ? null : <input type="hidden" name="service" value="on" />}
        <input name="name" placeholder="Token name" aria-label="Token name" className="field" />
        <select name="scope" aria-label="What the token can do" defaultValue="run" className="field w-auto">
          <option value="read">Read only</option>
          <option value="run">Read and start runs</option>
          <option value="admin">Full (import workflows)</option>
        </select>
        {tenantRows.length > 0 ? (
          <select name="tenantId" aria-label="Limit to a tenant" defaultValue="" className="field w-auto">
            {memberships.length > 0 ? null : <option value="">All tenants</option>}
            {tenantRows.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                Only {tenant.name}
              </option>
            ))}
          </select>
        ) : null}
        <select name="expiresDays" aria-label="Expiry" defaultValue="90" className="field w-auto">
          <option value="30">Expires in 30 days</option>
          <option value="90">Expires in 90 days</option>
          <option value="365">Expires in a year</option>
          <option value="0">Never expires</option>
        </select>
        <button type="submit" className="btn btn-sm">
          Create token
        </button>
      </form>
      <p className="hint mt-3">
        GET /api/v1/workflows, POST /api/v1/workflows/&lt;id&gt;/runs, GET /api/v1/runs/&lt;id&gt;, POST /api/v1/workflows/import. Prometheus can scrape /metrics without a token.
      </p>
    </Section>
  );
}
