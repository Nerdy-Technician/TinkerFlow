"use client";

import { startTransition, useActionState, useState } from "react";
import type { CheckState } from "@/lib/actions/auth-test";

// A "Test connection" button that checks what's in its surrounding form. It doesn't submit the form,
// because a form action clears the fields afterwards and the person would lose what they typed.
export function AuthCheck({ action }: { action: (previous: CheckState, formData: FormData) => Promise<CheckState> }) {
  const [result, check, pending] = useActionState(action, null);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <button
        type="button"
        className="btn btn-sm"
        disabled={pending}
        onClick={(event) => {
          const form = event.currentTarget.form;
          if (form) startTransition(() => check(new FormData(form)));
        }}
      >
        {pending ? "Testing…" : "Test connection"}
      </button>
      {result ? <p className={`min-w-0 truncate text-[13px] ${result.ok ? "text-ok" : "text-bad"}`} title={result.detail}>{result.ok ? "✓ " : "✕ "}{result.detail}</p> : null}
    </div>
  );
}

export function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="code min-w-0 flex-1 truncate !py-1.5">{value}</code>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
