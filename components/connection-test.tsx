"use client";

import { useActionState } from "react";
import type { ProbeReport } from "@/lib/integrations/probe";

export function ConnectionTest({ id, action }: { id: string; action: (prev: ProbeReport | null, formData: FormData) => Promise<ProbeReport> }) {
  const [report, formAction, pending] = useActionState(action, null);
  const tone = report?.tone === "ok" ? "notice-ok" : report?.tone === "warn" ? "border-warn/30 bg-warn/10 text-warn" : "notice-bad";

  return (
    <form action={formAction} className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Connection</h2>
        <button type="submit" className="btn btn-sm" disabled={pending}>
          {pending ? "Testing…" : "Test connection"}
        </button>
      </div>
      <div className="grid gap-2 p-4">
        <input type="hidden" name="id" value={id} />
        <p className="hint">Sends a GET to the base URL with this app’s credential. The response body is not shown.</p>
        {report ? <p className={`notice ${tone}`}>{report.message}</p> : null}
      </div>
    </form>
  );
}
