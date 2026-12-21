import { eq } from "drizzle-orm";
import { openSecret } from "../credentials/store";
import { getDb } from "../db/client";
import { credentials } from "../db/schema";
import { sendSmtp } from "../runner/smtp";
import { getSettings } from "../settings/store";

// Mail the instance sends itself (reports, notices), through the SMTP credential picked for
// failure emails under Settings → General.
export async function sendInstanceMail(message: { to: string; subject: string; text: string }): Promise<void> {
  const settings = await getSettings();
  if (!settings.failureNotifyCredentialId) throw new Error("Pick a mail credential under Settings → General first.");
  const [credential] = await getDb().select().from(credentials).where(eq(credentials.id, settings.failureNotifyCredentialId));
  if (!credential || credential.authType !== "smtp") throw new Error("The mail credential under Settings → General is missing or isn't SMTP.");
  const config = (credential.authConfig ?? {}) as { host?: string; port?: number; secure?: boolean; username?: string; from?: string };
  const secret = openSecret(credential.secretCiphertext);
  await sendSmtp({
    host: config.host ?? "",
    port: Number(config.port) || 587,
    secure: Boolean(config.secure),
    username: config.username ?? "",
    password: secret.password ?? "",
    from: config.from ?? config.username ?? "",
    to: message.to,
    subject: message.subject,
    text: message.text,
  });
}
