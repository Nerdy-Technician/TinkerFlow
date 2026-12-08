"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { inspectAvatar } from "../auth/avatar";
import { hashPassword, verifyPassword } from "../auth/login";
import { currentUser } from "../auth/session";
import { getDb } from "../db/client";
import { users } from "../db/schema";

function back(kind: "notice" | "error", message: string): never {
  redirect(`/settings/account?${kind}=${encodeURIComponent(message)}`);
}

export async function updateProfile(formData: FormData) {
  const user = await currentUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  await getDb().update(users).set({ name: name || null }).where(eq(users.id, user.id));
  await recordAudit(user.email, "account.profile_updated", user.email);
  revalidatePath("/", "layout");
  back("notice", "Profile saved.");
}

export async function uploadAvatar(formData: FormData) {
  const user = await currentUser();
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) back("error", "Choose an image.");
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = inspectAvatar(bytes);
    await getDb().update(users).set({ avatarBytes: bytes, avatarMime: mime, avatarUrl: null }).where(eq(users.id, user.id));
  } catch (error) {
    back("error", error instanceof Error ? error.message : "Could not use that image.");
  }
  await recordAudit(user.email, "account.avatar_updated", user.email, { source: "upload" });
  revalidatePath("/", "layout");
  back("notice", "Profile picture saved. It is used when your identity provider does not send one.");
}

export async function clearAvatar() {
  const user = await currentUser();
  await getDb().update(users).set({ avatarBytes: null, avatarMime: null, avatarUrl: null }).where(eq(users.id, user.id));
  await recordAudit(user.email, "account.avatar_updated", user.email, { source: "cleared" });
  revalidatePath("/", "layout");
  back("notice", "Profile picture removed. Gravatar is used when your identity provider does not send one.");
}

export async function changePassword(formData: FormData) {
  const user = await currentUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const [row] = await getDb().select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id));
  if (!row?.passwordHash) back("error", "Your account signs in through your directory or identity provider. Change your password there.");
  if (!(await verifyPassword(current, row.passwordHash))) back("error", "Your current password did not match.");
  if (next.length < 10) back("error", "Use at least 10 characters.");
  if (next !== confirm) back("error", "The new passwords did not match.");
  await getDb().update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, user.id));
  await recordAudit(user.email, "account.password_changed", user.email);
  back("notice", "Password changed.");
}
