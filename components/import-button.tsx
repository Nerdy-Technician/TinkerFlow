"use client";

import { useRef } from "react";
import { Icon } from "./ui";

// One button: it opens the file picker and imports as soon as a file is chosen.
export function ImportButton({ action }: { action: (formData: FormData) => void | Promise<void> }) {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form ref={form} action={action}>
      <input
        ref={input}
        name="file"
        type="file"
        accept="application/json,.json"
        aria-label="Workflow JSON file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          if (event.target.files?.length) form.current?.requestSubmit();
        }}
      />
      <button type="button" className="btn" title="Import workflow JSON exported from TinkerFlow" onClick={() => input.current?.click()}>
        <Icon name="upload" className="h-3.5 w-3.5" />
        Import
      </button>
    </form>
  );
}
