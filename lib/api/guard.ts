import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { asRole, hasRole, type Role } from "../auth/roles";
import { getScope, tokenScope, type Scope } from "../auth/scope";
import { getDb } from "../db/client";
import { apiTokens, users } from "../db/schema";

export type TokenScope = "read" | "run" | "admin";
const order: TokenScope[] = ["read", "run", "admin"];

export function asTokenScope(value: unknown): TokenScope {
  return order.includes(value as TokenScope) ? (value as TokenScope) : "read";
}

export function checkToken(
  row: { scope: string; expiresAt: Date | null; ownerDisabled: boolean; ownerRole: Role | null },
  need: TokenScope,
  now: Date,
): string | null {
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return "This token expired.";
  if (row.ownerDisabled) return "This token's user is disabled.";
  const has = asTokenScope(row.scope);
  if (order.indexOf(has) < order.indexOf(need)) return has === "read" ? "This token can only read." : "This token can read and start runs, not change workflows.";
  // A service token has no owner and was made by an admin.
  if (row.ownerRole) {
    if (need === "admin" && !hasRole(row.ownerRole, "editor")) return "This token's user can't edit workflows.";
    if (need === "run" && !hasRole(row.ownerRole, "operator")) return "This token's user can't start runs.";
  }
  return null;
}

export type ApiCaller = { token: typeof apiTokens.$inferSelect; scope: Scope };

// Returns the caller, or a Response to send back as is.
export async function requireApiToken(request: Request, need: TokenScope): Promise<ApiCaller | Response> {
  const header = request.headers.get("authorization") ?? "";
  const secret = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!secret) return Response.json({ error: "Send Authorization: Bearer tf_…" }, { status: 401 });
  const tokenHash = createHash("sha256").update(secret).digest("hex");
  const db = getDb();
  const [row] = await db.select().from(apiTokens).where(eq(apiTokens.tokenHash, tokenHash));
  if (!row) return Response.json({ error: "Unknown token" }, { status: 401 });
  const [owner] = row.userId ? await db.select().from(users).where(eq(users.id, row.userId)) : [];
  if (row.userId && !owner) return Response.json({ error: "Unknown token" }, { status: 401 });
  const ownerRole = owner ? asRole(owner.role) : null;
  const refused = checkToken({ scope: row.scope, expiresAt: row.expiresAt, ownerDisabled: Boolean(owner?.disabledAt), ownerRole }, need, new Date());
  if (refused) return Response.json({ error: refused }, { status: refused === "This token expired." ? 401 : 403 });
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.id));
  const ownerScope: Scope = owner ? await getScope({ id: owner.id, role: ownerRole ?? "viewer" }) : { all: true };
  const scope = tokenScope(row.tenantId, ownerScope);
  if (!scope) return Response.json({ error: "This token's user no longer has access to its tenant." }, { status: 403 });
  return { token: row, scope };
}
