"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { getScope, scopeAllows, tenantFilter } from "../auth/scope";
import { requireRole } from "../auth/session";
import { writeRecord } from "../data/records";
import { getDb } from "../db/client";
import { dataRecords } from "../db/schema";

function back(params: Record<string, string>) {
  const query = new URLSearchParams(params).toString();
  return `/data${query ? `?${query}` : ""}`;
}

export async function saveDataRecord(formData: FormData) {
  const actor = await requireRole("editor");
  const id = String(formData.get("id") ?? "");
  const text = String(formData.get("value") ?? "");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    redirect(back({ error: "The value must be JSON. Wrap text in quotes." }));
  }
  const db = getDb();
  const [record] = await db.select().from(dataRecords).where(eq(dataRecords.id, id));
  if (!record || !scopeAllows(await getScope(actor), record.tenantId)) redirect(back({ error: "That record is gone." }));
  await writeRecord(record.tenantId, record.key, value);
  await recordAudit(actor.email, "data.updated", record.key, { tenantId: record.tenantId });
  redirect(back({ notice: `Saved ${record.key}.` }));
}

export async function addDataRecord(formData: FormData) {
  const actor = await requireRole("editor");
  const key = String(formData.get("key") ?? "").trim();
  const tenantId = String(formData.get("tenantId") ?? "") || null;
  if (!scopeAllows(await getScope(actor), tenantId)) redirect(back({ error: "You can't add records for that tenant." }));
  let value: unknown;
  try {
    value = JSON.parse(String(formData.get("value") ?? "null") || "null");
  } catch {
    redirect(back({ error: "The value must be JSON. Wrap text in quotes." }));
  }
  try {
    await writeRecord(tenantId, key, value);
  } catch (error) {
    redirect(back({ error: error instanceof Error ? error.message : "Could not save that record." }));
  }
  await recordAudit(actor.email, "data.updated", key, { tenantId });
  redirect(back({ notice: `Saved ${key}.` }));
}

export async function deleteDataRecords(formData: FormData) {
  const actor = await requireRole("editor");
  const ids = formData.getAll("id").map(String).filter(Boolean);
  if (ids.length === 0) redirect(back({ error: "Select a record to delete." }));
  const scope = await getScope(actor);
  const db = getDb();
  const rows = await db.select().from(dataRecords).where(inArray(dataRecords.id, ids));
  const allowed = rows.filter((row) => scopeAllows(scope, row.tenantId));
  if (allowed.length > 0) await db.delete(dataRecords).where(inArray(dataRecords.id, allowed.map((row) => row.id)));
  await recordAudit(actor.email, "data.deleted", "", { keys: allowed.map((row) => row.key).slice(0, 50), count: allowed.length });
  redirect(back({ notice: `Deleted ${allowed.length} record${allowed.length === 1 ? "" : "s"}.` }));
}

// Clears every record under a key prefix (or all of them) for one tenant, or the instance-wide records.
export async function clearDataRecords(formData: FormData) {
  const actor = await requireRole("editor");
  const prefix = String(formData.get("prefix") ?? "").trim();
  const tenant = String(formData.get("tenant") ?? "");
  const tenantId = tenant && tenant !== "none" ? tenant : null;
  const scope = await getScope(actor);
  if (!scopeAllows(scope, tenantId)) redirect(back({ error: "You can't clear records for that tenant." }));
  const removed = await getDb()
    .delete(dataRecords)
    .where(
      and(
        tenant === "" ? undefined : tenantId ? eq(dataRecords.tenantId, tenantId) : isNull(dataRecords.tenantId),
        prefix ? sql`starts_with(${dataRecords.key}, ${prefix})` : undefined,
        tenantFilter(scope, dataRecords.tenantId),
      ),
    )
    .returning({ id: dataRecords.id });
  await recordAudit(actor.email, "data.cleared", prefix, { tenant: tenant || "all", count: removed.length });
  redirect(back({ notice: `Cleared ${removed.length} record${removed.length === 1 ? "" : "s"}.` }));
}
