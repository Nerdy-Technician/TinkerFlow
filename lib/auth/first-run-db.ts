import { count, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import type { FirstAdminStore } from "./first-run";

export async function hasAnyUser(): Promise<boolean> {
  const [row] = await getDb().select({ value: count() }).from(users);
  return Number(row?.value ?? 0) > 0;
}

// The lock makes two wizard submissions at the same moment queue up, so only one becomes the admin.
export const firstAdminStore: FirstAdminStore = {
  insertIfFirst: (user) =>
    getDb().transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('tinkerflow:first-run'))`);
      const [row] = await tx.select({ value: count() }).from(users);
      if (Number(row?.value ?? 0) > 0) return false;
      await tx.insert(users).values({ email: user.email, name: user.name, passwordHash: user.passwordHash, role: "admin", authSource: "local" });
      return true;
    }),
};
