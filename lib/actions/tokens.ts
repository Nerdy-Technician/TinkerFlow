"use server";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { currentUser, requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { apiTokens } from "../db/schema";

export async function createApiToken(formData: FormData) {
  const service = formData.get("service") === "on";
  const actor = service ? await requireRole("admin") : await currentUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80) || "API token";
  const secret = `tf_${randomBytes(24).toString("base64url")}`;
  const tokenHash = createHash("sha256").update(secret).digest("hex");
  await getDb().insert(apiTokens).values({ name, prefix: secret.slice(0, 10), tokenHash, userId: service ? null : actor.id });
  await recordAudit(actor.email, "token.created", name, { service });
  const back = service ? "/settings/tokens" : "/settings/account";
  revalidatePath(back);
  redirect(`${back}?issued=${encodeURIComponent(secret)}`);
}

export async function deleteApiToken(formData: FormData) {
  const actor = await currentUser();
  const id = String(formData.get("id") ?? "");
  const service = formData.get("service") === "on";
  if (service) await requireRole("admin");
  const db = getDb();
  await db.delete(apiTokens).where(service ? and(eq(apiTokens.id, id), isNull(apiTokens.userId)) : and(eq(apiTokens.id, id), eq(apiTokens.userId, actor.id)));
  await recordAudit(actor.email, "token.deleted", id, { service });
  redirect(service ? "/settings/tokens" : "/settings/account");
}
