"use client";

import { useEffect, useState } from "react";

export function FormResult({ token, runId, waiting, initial }: { token: string; runId: string; waiting: string; initial: { pending: boolean; message: string } }) {
  const [result, setResult] = useState(initial);

  useEffect(() => {
    if (!result.pending) return;
    let stopped = false;
    const timer = setInterval(() => {
      void fetch(`/f/${token}/r/${runId}/status`)
        .then((response) => (response.ok ? response.json() : null))
        .then((payload: { pending?: boolean; message?: string } | null) => {
          if (stopped || !payload || typeof payload.pending !== "boolean") return;
          setResult({ pending: payload.pending, message: payload.message ?? "" });
        })
        .catch(() => undefined);
    }, 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [result.pending, runId, token]);

  return (
    <section className="panel grid gap-2 p-5">
      <h2 className="text-sm font-semibold">{result.pending ? "Working on it" : "Received"}</h2>
      <p className="text-[13px] text-muted">{result.pending ? waiting || "The request is queued." : result.message}</p>
      <a href={`/f/${token}`} className="btn w-fit">
        Submit another
      </a>
    </section>
  );
}
