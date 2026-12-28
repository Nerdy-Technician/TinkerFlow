"use client";

import { useState } from "react";
import { Icon } from "./ui";

export function CopyButton({ text, label = "Copy link", className = "btn btn-sm" }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      title={text}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <Icon name="copy" className="h-3.5 w-3.5" />
      {copied ? "Copied" : label}
    </button>
  );
}
