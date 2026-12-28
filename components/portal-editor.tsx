"use client";

import { formLinkNote } from "@/lib/forms/access";
import { CopyButton } from "./copy-button";
import type { FormAccess } from "@/lib/workflows/types";

export function DeletePortalButton({ id, name, action }: { id: string; name: string; action: (formData: FormData) => void | Promise<void> }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        className="btn"
        onClick={(event) => {
          if (!confirm(`Delete ${name}?`)) event.preventDefault();
        }}
      >
        Delete
      </button>
    </form>
  );
}

export function PortalEditor({
  id,
  name,
  intro,
  access,
  tenantId,
  accent,
  formIds,
  forms,
  tenants,
  publishedUrl,
  saveAction,
}: {
  id: string;
  name: string;
  intro: string;
  access: FormAccess;
  tenantId: string;
  accent: string;
  formIds: string[];
  forms: { id: string; name: string }[];
  tenants: { id: string; name: string }[];
  publishedUrl: string;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  const linkNote = formLinkNote(publishedUrl);
  return (
    <form action={saveAction} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <input type="hidden" name="id" value={id} />
      <section className="panel grid gap-4 p-4">
        <label className="grid gap-1.5">
          <span className="label">Name</span>
          <input name="name" defaultValue={name} className="field" required />
        </label>
        <label className="grid gap-1.5">
          <span className="label">Introduction</span>
          <textarea name="intro" defaultValue={intro} rows={3} className="field" placeholder="What this client can do here." />
        </label>
        <div className="grid gap-1.5">
          <span className="label">Forms on this app</span>
          <p className="hint">These are the requests a client can start. Each one still opens its own form.</p>
          {forms.length === 0 ? <p className="hint">No forms yet. Create one under Forms, then add it here.</p> : null}
          <ul className="grid gap-1">
            {forms.map((form) => (
              <li key={form.id}>
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" name="formId" value={form.id} defaultChecked={formIds.includes(form.id)} />
                  {form.name}
                </label>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <div className="grid gap-4">
        <section className="panel grid gap-3 p-4">
          <label className="grid gap-1.5">
            <span className="label">Who can open this</span>
            <select name="access" defaultValue={access} className="field" aria-label="Who can open this">
              <option value="public">Anyone with the link</option>
              <option value="signed_in">People signed in to TinkerFlow</option>
              <option value="tenant">People on one tenant</option>
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="label">Tenant</span>
            <select name="tenantId" defaultValue={tenantId} className="field" aria-label="Tenant">
              <option value="">Choose a tenant</option>
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
            <p className="hint">Used when access is limited to one tenant. Branding stays on this app for every client who can open it.</p>
          </label>
          <label className="grid gap-1.5">
            <span className="label">Accent</span>
            <input name="accent" defaultValue={accent} placeholder="#ef4c14" className="field font-mono" aria-label="Accent" />
          </label>
          <button type="submit" className="btn btn-primary w-fit">
            Save
          </button>
        </section>
        <section className="panel grid gap-2 p-4">
          <span className="label">Link</span>
          <p className="hint break-all">{publishedUrl}</p>
          {linkNote ? <p className="notice notice-warn">{linkNote}</p> : null}
          <span className="flex gap-2">
            <CopyButton text={publishedUrl} className="btn" />
            <a href={publishedUrl} target="_blank" rel="noreferrer" className="btn w-fit">
              Open
            </a>
          </span>
        </section>
      </div>
    </form>
  );
}
