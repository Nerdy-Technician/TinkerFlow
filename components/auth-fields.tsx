"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

// A password input with a show/hide toggle and a Caps Lock warning.
export function PasswordField({ id, name, autoComplete }: { id: string; name: string; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  return (
    <div className="grid gap-1.5">
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          className="field !h-10 pr-16"
          onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
          onKeyDown={(event) => setCapsLock(event.getModifierState("CapsLock"))}
          onBlur={() => setCapsLock(false)}
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-controls={id}
          aria-pressed={visible}
          className="absolute inset-y-1 right-1 cursor-pointer rounded px-2 text-[11px] font-medium text-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:ring-2 focus-visible:ring-ember/40 focus-visible:outline-none"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {capsLock ? (
        <p className="text-[11px] text-warn" role="status">
          Caps Lock is on.
        </p>
      ) : null}
    </div>
  );
}

// The form's submit button, disabled with a spinner while the sign-in request is in flight.
export function SubmitButton({ children, pendingLabel, primary = true }: { children: React.ReactNode; pendingLabel: string; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={`btn !h-10 w-full ${primary ? "btn-primary" : ""}`} type="submit" disabled={pending} aria-busy={pending}>
      {pending ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
