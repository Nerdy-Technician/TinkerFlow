import { eq } from "drizzle-orm";
import { Notices, Section } from "@/components/ui";
import { saveGeneralSettings } from "@/lib/actions/admin";
import { requireAdminPage } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { credentials } from "@/lib/db/schema";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

export default async function GeneralSettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  await requireAdminPage();
  const { error, notice } = await searchParams;
  const settings = await getSettings();
  const origin = resolvePublicUrl(settings.publicUrl);
  const smtp = await getDb().select({ id: credentials.id, name: credentials.name }).from(credentials).where(eq(credentials.authType, "smtp"));

  return (
    <>
      <Notices error={error} notice={notice} />
      <form action={saveGeneralSettings}>
        <Section
          title="Instance"
          description="Applies to everyone on this TinkerFlow."
          footer={
            <button type="submit" className="btn btn-primary btn-sm">
              Save
            </button>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="instance-name" className="label">
                Instance name
              </label>
              <input id="instance-name" name="instanceName" defaultValue={settings.instanceName} maxLength={60} className="field" />
              <p className="hint">Shown in the sidebar and on the sign-in page. Useful when you run more than one.</p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="retention" className="label">
                Keep run history for
              </label>
              <div className="flex items-center gap-2">
                <input id="retention" name="runRetentionDays" type="number" min={0} max={3650} defaultValue={settings.runRetentionDays} className="field w-28 font-mono" />
                <span className="text-[13px] text-muted">days</span>
              </div>
              <p className="hint">The worker deletes older runs every hour. 0 keeps everything.</p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="public-url" className="label">
                Public URL
              </label>
              <input id="public-url" name="publicUrl" defaultValue={settings.publicUrl} placeholder={process.env.AUTH_URL || "https://flow.example.com"} className="field font-mono" />
              <p className="hint">Used for webhooks, forms, and OAuth callbacks. Leave blank to use AUTH_URL. Currently {origin}. Outside your LAN this must be https.</p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="ai-model" className="label">
                AI model
              </label>
              <input id="ai-model" name="aiModel" defaultValue={settings.aiModel} placeholder={process.env.AI_MODEL || "claude-opus-5-5"} className="field font-mono" />
              <p className="hint">Blank uses AI_MODEL, then Claude Opus 5.5. A step can still name its own model, or call an OpenAI-compatible endpoint such as LocalAI. The key is ANTHROPIC_API_KEY or an AI credential.</p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="failure-email" className="label">
                Email when a run fails
              </label>
              <input id="failure-email" name="failureNotifyEmail" type="email" defaultValue={settings.failureNotifyEmail} className="field" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="failure-credential" className="label">
                SMTP app
              </label>
              <select id="failure-credential" name="failureNotifyCredentialId" defaultValue={settings.failureNotifyCredentialId} className="field">
                <option value="">Do not send mail</option>
                {smtp.map((credential) => (
                  <option key={credential.id} value={credential.id}>
                    {credential.name}
                  </option>
                ))}
              </select>
              <p className="hint">Add an SMTP app under Apps → Mail and webhooks. Error-trigger workflows also run, with the failed run in {"{{trigger.body}}"}.</p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="failure-channel" className="label">
                Also notify
              </label>
              <select id="failure-channel" name="failureChannel" defaultValue={settings.failureChannel} className="field">
                <option value="">No extra channel</option>
                <option value="webhook">Webhook</option>
                <option value="ntfy">ntfy</option>
                <option value="gotify">Gotify</option>
                <option value="discord">Discord</option>
                <option value="slack">Slack</option>
                <option value="teams">Microsoft Teams</option>
                <option value="telegram">Telegram</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="failure-url" className="label">
                Notification URL
              </label>
              <input id="failure-url" name="failureChannelUrl" defaultValue={settings.failureChannelUrl} placeholder="https://ntfy.sh/tinkerflow" className="field font-mono" />
              <p className="hint">A Slack, Teams or Discord incoming webhook, an ntfy topic URL, a Gotify message URL with ?token=, a Telegram sendMessage URL with ?chat_id=, or any JSON webhook. Alerts link to the failed run.</p>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <label htmlFor="gelf-url" className="label">
                Logs
              </label>
              <input id="gelf-url" name="gelfUrl" defaultValue={settings.gelfUrl} placeholder="udp://graylog.example:12201" className="field font-mono" />
              <p className="hint">GELF over UDP or HTTP. Each finished run sends a short message Graylog can ingest. Prometheus scrapes /metrics.</p>
            </div>
          </div>
        </Section>
      </form>
    </>
  );
}
