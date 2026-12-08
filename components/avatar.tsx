"use client";

import { useState } from "react";

export function Avatar({ src, name, className = "h-7 w-7" }: { src: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold uppercase ${className}`}>
        {(name || "?").slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" onError={() => setFailed(true)} className={`shrink-0 rounded-full object-cover ${className}`} />
  );
}
