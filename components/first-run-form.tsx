"use client";

import { useActionState } from "react";
import { createFirstAdmin } from "@/lib/actions/first-run";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

export function FirstRunForm({ tokenRequired }: { tokenRequired: boolean }) {
  const [state, formAction, pending] = useActionState(createFirstAdmin, null);
  const errors = state?.errors ?? {};

  return (
    <form action={formAction} className="mt-6 grid gap-4" noValidate>
      {tokenRequired ? (
        <Field id="token" label="Setup token" hint="The SETUP_TOKEN value from this server's .env file." error={errors.token}>
          <input id="token" name="token" type="password" autoComplete="off" required autoFocus className="field !h-9 font-mono" />
        </Field>
      ) : null}
      <Field id="name" label="Your name" error={errors.name}>
        <input id="name" name="name" autoComplete="name" required autoFocus={!tokenRequired} defaultValue={state?.values?.name} className="field !h-9" />
      </Field>
      <Field id="email" label="Email" hint="You'll sign in with this." error={errors.email}>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.values?.email} className="field !h-9" />
      </Field>
      <Field id="password" label="Password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} error={errors.password}>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required className="field !h-9" />
      </Field>
      <Field id="confirm" label="Password again" error={errors.confirm}>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="field !h-9" />
      </Field>
      {errors.form ? <p className="notice notice-bad">{errors.form}</p> : null}
      <button className="btn btn-primary !h-9" type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create admin account"}
      </button>
    </form>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {error ? <p className="text-[12px] text-[var(--bad)]">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}
