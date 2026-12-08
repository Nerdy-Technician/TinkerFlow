"use client";

import { useEffect, useSyncExternalStore } from "react";
import { themeStorageKey, type ThemeChoice } from "@/lib/theme";

const changeEvent = "tinkerflow-theme-change";
const choices: { value: ThemeChoice; label: string; icon: React.ReactNode }[] = [
  {
    value: "system",
    label: "Match system",
    icon: <path d="M2.5 3.5h11v7h-11zM6 13.5h4M8 10.5v3" />,
  },
  {
    value: "light",
    label: "Light",
    icon: (
      <>
        <circle cx="8" cy="8" r="2.75" />
        <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
      </>
    ),
  },
  {
    value: "dark",
    label: "Dark",
    icon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" />,
  },
];

function readChoice(): ThemeChoice {
  const stored = localStorage.getItem(themeStorageKey);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function ThemeToggle() {
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system" as ThemeChoice);

  useEffect(() => {
    apply(choice);
    if (choice !== "system") return;
    const query = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [choice]);

  return (
    <div className="flex h-7 items-center gap-0.5 rounded-md border border-nav-line p-0.5" role="radiogroup" aria-label="Theme">
      {choices.map((item) => (
        <button
          key={item.value}
          type="button"
          role="radio"
          aria-checked={choice === item.value}
          title={item.label}
          onClick={() => {
            if (item.value === "system") localStorage.removeItem(themeStorageKey);
            else localStorage.setItem(themeStorageKey, item.value);
            window.dispatchEvent(new Event(changeEvent));
          }}
          className={`inline-flex h-full flex-1 items-center justify-center rounded ${choice === item.value ? "bg-white/10 text-nav-ink" : "text-nav-muted hover:text-nav-ink"}`}
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {item.icon}
          </svg>
          <span className="sr-only">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
