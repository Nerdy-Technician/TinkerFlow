import { installMailApp, updateMailApp } from "@/lib/actions/relays";
import type { MailApp } from "@/lib/relays/catalog";

export function AddMailForm({ preset, tenants }: { preset: MailApp; tenants: { id: string; name: string }[] }) {
  return (
    <form action={installMailApp} className="grid gap-2">
      <input type="hidden" name="provider" value={preset.id} />
      <p className="hint">{preset.hint}</p>
      <input name="name" required placeholder={`Name, such as ${preset.name} production`} aria-label="App name" className="field" />
      {preset.kind === "smtp" ? <SmtpFields preset={preset} /> : <WebhookFields preset={preset} creating />}
      <TenantField tenants={tenants} />
      <button type="submit" className="btn btn-primary btn-sm justify-self-start">
        Add app
      </button>
    </form>
  );
}

export function EditMailForm({
  id,
  name,
  preset,
  host,
  port,
  username,
  from,
  secure,
  allowPrivateNetwork,
}: {
  id: string;
  name: string;
  preset: MailApp;
  host: string;
  port: number;
  username: string;
  from: string;
  secure: boolean;
  allowPrivateNetwork: boolean;
}) {
  return (
    <form action={updateMailApp} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="provider" value={preset.id} />
      <p className="hint">{preset.hint} The password or URL is not shown again. Leave it blank to keep the saved one.</p>
      <input name="name" required defaultValue={name} aria-label="App name" className="field" />
      {preset.kind === "smtp" ? (
        <SmtpFields preset={{ ...preset, host, port, username, secure, privateNetwork: allowPrivateNetwork }} from={from} passwordRequired={false} />
      ) : (
        <WebhookFields preset={preset} creating={false} />
      )}
      <button type="submit" className="btn btn-primary btn-sm justify-self-start">
        Save
      </button>
    </form>
  );
}

function SmtpFields({ preset, from = "", passwordRequired = true }: { preset: MailApp; from?: string; passwordRequired?: boolean }) {
  return (
    <>
      <input name="host" key={`${preset.id}-host`} defaultValue={preset.host} required placeholder="smtp.example.com" aria-label="SMTP host" className="field font-mono" />
      <div className="grid grid-cols-2 gap-2">
        <input name="port" key={`${preset.id}-port`} defaultValue={preset.port} type="number" min={1} max={65535} aria-label="SMTP port" className="field font-mono" />
        <input name="from" required defaultValue={from} placeholder="From address" aria-label="From address" className="field" />
      </div>
      <input name="username" key={`${preset.id}-user`} defaultValue={preset.username} placeholder="SMTP username" aria-label="SMTP username" className="field font-mono" />
      <input name="password" type="password" required={passwordRequired} placeholder={passwordRequired ? "Password or API key" : "New password or API key"} aria-label="SMTP password" className="field" />
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" name="secure" defaultChecked={preset.secure} />
        Implicit TLS (port 465). Leave off for STARTTLS on 587.
      </label>
      <label className="flex items-center gap-2 text-[13px]">
        <input type="checkbox" name="allowPrivateNetwork" defaultChecked={preset.privateNetwork} />
        Server is on a private network
      </label>
    </>
  );
}

function WebhookFields({ preset, creating }: { preset: MailApp; creating: boolean }) {
  return (
    <input
      name="url"
      type="url"
      required={creating}
      placeholder={preset.server}
      aria-label="Webhook URL"
      className="field font-mono"
    />
  );
}

function TenantField({ tenants }: { tenants: { id: string; name: string }[] }) {
  if (tenants.length === 0) return null;
  return (
    <select name="tenantId" aria-label="Tenant" className="field" defaultValue="">
      <option value="">Any tenant</option>
      {tenants.map((tenant) => (
        <option key={tenant.id} value={tenant.id}>
          {tenant.name}
        </option>
      ))}
    </select>
  );
}
