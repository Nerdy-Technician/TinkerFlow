import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { auth } from "./config";
import { profileImage } from "./avatar";
import { asRole, hasRole, roleLabels, type Role } from "./roles";

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  authSource: string;
  hasPassword: boolean;
  image: string;
};

export class ForbiddenError extends Error {}

const loadUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;
  const [row] = await getDb().select().from(users).where(eq(users.email, email.toLowerCase()));
  if (!row || row.disabledAt) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: asRole(row.role),
    authSource: row.authSource,
    hasPassword: Boolean(row.passwordHash),
    image: profileImage({ id: row.id, email: row.email, avatarUrl: row.avatarUrl, hasUpload: Boolean(row.avatarBytes) }),
  };
});

export async function sessionUser(): Promise<CurrentUser | null> {
  return loadUser();
}

export async function currentUser(): Promise<CurrentUser> {
  const user = await loadUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireUser(): Promise<string> {
  return (await currentUser()).email;
}

export async function requireRole(role: Role): Promise<CurrentUser> {
  const user = await currentUser();
  if (!hasRole(user.role, role)) throw new ForbiddenError(`This needs the ${roleLabels[role]} role. You are ${roleLabels[user.role]}.`);
  return user;
}

export async function requireAdminPage(): Promise<CurrentUser> {
  const user = await currentUser();
  if (!hasRole(user.role, "admin")) redirect("/settings/account");
  return user;
}

export async function hasTwoFactor(userId: string): Promise<boolean> {
  const [row] = await getDb().select({ enabledAt: users.totpEnabledAt }).from(users).where(eq(users.id, userId));
  return Boolean(row?.enabledAt);
}
