import { desc, eq, isNull } from "drizzle-orm";
import { Section } from "@/components/ui";
import { createApiToken, deleteApiToken } from "@/lib/actions/tokens";
import { getDb } from "@/lib/db/client";
import { apiTokens } from "@/lib/db/schema";

export async function ApiTokenList({ userId, issued }: { userId: string | null; issued?: string }) {
  const rows = userId
    ? await getDb().select().from(apiTokens).where(eq(apiTokens.userId, userId)).orderBy(desc(apiTokens.createdAt))
    : await getDb().select().from(apiTokens).where(isNull(apiTokens.userId)).orderBy(desc(apiTokens.createdAt));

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
      <form action={createApiToken} className="flex gap-2">
        {userId ? null : <input type="hidden" name="service" value="on" />}
        <input name="name" placeholder="Token name" aria-label="Token name" className="field" />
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
