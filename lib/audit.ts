import { getDb } from "./db/client";
import { auditEvents } from "./db/schema";

export async function recordAudit(actor: string, action: string, target = "", detail: Record<string, unknown> = {}) {
  try {
    await getDb().insert(auditEvents).values({ actor, action, target, detail });
  } catch (error) {
    console.error("audit write failed", error instanceof Error ? error.message : error);
  }
}
