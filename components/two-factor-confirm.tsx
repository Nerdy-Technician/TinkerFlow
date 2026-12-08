"use client";

import { useActionState } from "react";
import { confirmTwoFactor } from "@/lib/actions/two-factor";

export function TwoFactorConfirm({ doneHref = "/settings/account" }: { doneHref?: string }) {
  const [state, formAction, pending] = useActionState(confirmTwoFactor, null);
  if (state?.codes) {
    return (
      <div className="grid gap-2">
        <p className="notice notice-ok">Two-factor is on. Save these recovery codes somewhere safe. Each one works once, and they won&apos;t be shown again.</p>
        <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
          {state.codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <a href={doneHref} className="btn btn-sm w-fit">
          I saved them
        </a>
      </div>
    );
  }
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" aria-label="Code from your app" required className="field w-32 font-mono" />
      <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
        Turn on
      </button>
      {state?.error ? <p className="notice notice-bad w-full">{state.error}</p> : null}
    </form>
  );
}
