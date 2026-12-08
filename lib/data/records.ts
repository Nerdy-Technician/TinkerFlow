import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../db/client";
import { dataRecords } from "../db/schema";

const keyPattern = /^[a-zA-Z0-9_.:-]{1,200}$/;

function whereKey(tenantId: string | null, key: string) {
  return and(tenantId ? eq(dataRecords.tenantId, tenantId) : isNull(dataRecords.tenantId), eq(dataRecords.key, key));
}

export async function readRecord(tenantId: string | null, key: string): Promise<unknown> {
  const [row] = await getDb().select().from(dataRecords).where(whereKey(tenantId, key));
  return row?.value ?? null;
}

export async function writeRecord(tenantId: string | null, key: string, value: unknown): Promise<void> {
  if (!keyPattern.test(key)) throw new Error("Store keys use letters, numbers, and . _ : -");
  const db = getDb();
  const [existing] = await db.select({ id: dataRecords.id }).from(dataRecords).where(whereKey(tenantId, key));
  if (existing) {
    await db.update(dataRecords).set({ value, updatedAt: new Date() }).where(eq(dataRecords.id, existing.id));
    return;
  }
  await db.insert(dataRecords).values({ tenantId, key, value });
}

export async function deleteRecord(tenantId: string | null, key: string): Promise<void> {
  await getDb().delete(dataRecords).where(whereKey(tenantId, key));
}
