"use client";

import { useEffect, useRef, useState } from "react";

export function AppMark({ src, name, className = "h-8 w-8" }: { src?: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const node = image.current;
    if (node && src && node.complete && node.naturalWidth === 0) setFailed(src);
  }, [src]);

  if (!src || failed === src) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center rounded-md border border-line bg-sunken font-mono text-[11px] font-medium text-muted ${className}`}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // App icons come from many hosts and some are SVGs, so next/image's optimiser doesn't fit here.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={image}
      src={src}
      alt=""
      onError={() => setFailed(src)}
      className={`shrink-0 rounded-md border border-line bg-sunken object-contain p-[3px] ${className}`}
    />
  );
}
