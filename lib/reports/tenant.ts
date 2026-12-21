import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { tenants } from "../db/schema";
import { sendInstanceMail } from "../mail/instance";
import { getSettings } from "../settings/store";
import { resolvePublicUrl } from "../settings/public-url";
import { timeSavedReport } from "./queries";
import { parseRecipients, reportDays, reportDue, reportText } from "./schedule";

export async function sendTenantReport(tenantId: string, now = new Date()): Promise<number> {
  const db = getDb();
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId));
  if (!tenant) throw new Error("That tenant no longer exists.");
  const recipients = parseRecipients(tenant.reportRecipients);
  if (recipients.length === 0) throw new Error("Add at least one recipient.");
  const days = reportDays(tenant.reportSchedule);
  const report = await timeSavedReport({ days, tenantId, scope: { all: true } });
  const settings = await getSettings();
  const { subject, text } = reportText({
    tenant: tenant.name,
    instance: settings.instanceName,
    days,
    report,
    link: `${resolvePublicUrl(settings.publicUrl)}/dashboard?tenant=${tenant.id}&days=${days}`,
  });
  await sendInstanceMail({ to: recipients.join(", "), subject, text });
  await db.update(tenants).set({ reportLastSentAt: now }).where(eq(tenants.id, tenantId));
  return recipients.length;
}

// Called by the worker every few minutes; sends whichever reports are due.
export async function sendDueReports(now = new Date()): Promise<number> {
  const rows = await getDb().select({ id: tenants.id, name: tenants.name, schedule: tenants.reportSchedule, lastSent: tenants.reportLastSentAt }).from(tenants);
  let sent = 0;
  for (const row of rows) {
    if (!reportDue(row.schedule, row.lastSent, now)) continue;
    try {
      await sendTenantReport(row.id, now);
      sent += 1;
    } catch (error) {
      console.error(`report for ${row.name} failed`, error);
    }
  }
  return sent;
}
