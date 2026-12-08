"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { currentUser, requireRole } from "../auth/session";
import { generateSecret, makeRecoveryCodes, verifyTotp } from "../auth/totp";
import { openSecret, sealSecret } from "../credentials/store";
import { getDb } from "../db/client";
import { users } from "../db/schema";

export type ConfirmState = { error?: string; codes?: string[] } | null;

export async function startTwoFactor() {
  const user = await currentUser();
  await getDb()
    .update(users)
    .set({ totpSecretCiphertext: sealSecret({ secret: generateSecret() }), totpEnabledAt: null, recoveryCodes: [] })
    // Setup can't replace a secret that's already on: turning it off needs a current code.
    .where(and(eq(users.id, user.id), isNull(users.totpEnabledAt)));
  revalidatePath("/", "layout");
}

export async function confirmTwoFactor(_previous: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const user = await currentUser();
  const db = getDb();
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!row?.totpSecretCiphertext || row.totpEnabledAt) return { error: "Start setup again." };
  const secret = openSecret(row.totpSecretCiphertext).secret ?? "";
  if (!verifyTotp(secret, String(formData.get("code") ?? ""), Date.now())) return { error: "That code didn't match. Check the time on your phone and try the next code." };
  const { plain, hashed } = makeRecoveryCodes();
  await db.update(users).set({ totpEnabledAt: new Date(), recoveryCodes: hashed }).where(eq(users.id, user.id));
  await recordAudit(user.email, "auth.2fa_enabled", user.email, {});
  return { codes: plain };
}

export async function disableTwoFactor(formData: FormData) {
  const user = await currentUser();
  const db = getDb();
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  const secret = row?.totpSecretCiphertext ? (openSecret(row.totpSecretCiphertext).secret ?? "") : "";
  if (!secret || !verifyTotp(secret, String(formData.get("code") ?? ""), Date.now())) {
    redirect(`/settings/account?error=${encodeURIComponent("Enter a current code to turn off two-factor.")}`);
  }
  await db.update(users).set({ totpSecretCiphertext: null, totpEnabledAt: null, recoveryCodes: [] }).where(eq(users.id, user.id));
  await recordAudit(user.email, "auth.2fa_disabled", user.email, {});
  redirect(`/settings/account?notice=${encodeURIComponent("Two-factor is off.")}`);
}

export async function resetTwoFactor(formData: FormData) {
  const actor = await requireRole("admin");
  const userId = String(formData.get("userId") ?? "");
  const [gone] = await getDb()
    .update(users)
    .set({ totpSecretCiphertext: null, totpEnabledAt: null, recoveryCodes: [] })
    .where(eq(users.id, userId))
    .returning({ email: users.email });
  await recordAudit(actor.email, "auth.2fa_reset", gone?.email ?? userId, {});
  redirect(`/settings/users?notice=${encodeURIComponent(`Two-factor reset for ${gone?.email ?? "that user"}.`)}`);
}
