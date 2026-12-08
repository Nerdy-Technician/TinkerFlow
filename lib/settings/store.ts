import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { instanceSettings } from "../db/schema";
import { parseSettings, type InstanceSettings } from "./values";

export async function getSettings(): Promise<InstanceSettings> {
  const [row] = await getDb().select({ values: instanceSettings.values }).from(instanceSettings).where(eq(instanceSettings.id, 1));
  return parseSettings(row?.values);
}

export async function saveSettings(patch: Partial<InstanceSettings>): Promise<InstanceSettings> {
  const next = parseSettings({ ...(await getSettings()), ...patch });
  await getDb()
    .insert(instanceSettings)
    .values({ id: 1, values: next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: instanceSettings.id, set: { values: next, updatedAt: new Date() } });
  return next;
}
