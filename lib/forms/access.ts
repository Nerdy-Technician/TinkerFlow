import type { FormAccess } from "../workflows/types";

export type FormAccessDecision = "allow" | "signin" | "closed" | "deny";

export function formAccessMode(value: unknown): FormAccess {
  return value === "signed_in" || value === "tenant" ? value : "public";
}

export function decideFormAccess(
  access: FormAccess,
  input: { signedIn: boolean; admin: boolean; tenantChosen: boolean; member: boolean },
): FormAccessDecision {
  if (access === "public") return "allow";
  if (!input.signedIn) return "signin";
  if (access === "signed_in") return "allow";
  if (!input.tenantChosen) return input.admin ? "allow" : "closed";
  return input.admin || input.member ? "allow" : "deny";
}

export function safeFormNext(value: string | undefined): string {
  const local = value?.startsWith("/f/") || value?.startsWith("/p/") || value?.startsWith("/a/");
  if (!value || !local || value.startsWith("//") || value.includes("\\") || value.includes("..")) return "/workflows";
  try {
    const url = new URL(value, "http://local");
    if (url.origin !== "http://local" || !(url.pathname.startsWith("/f/") || url.pathname.startsWith("/p/") || url.pathname.startsWith("/a/"))) return "/workflows";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/workflows";
  }
}

export function formLinkNote(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^\[|\]$/g, "");
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    if (local || parsed.protocol !== "https:") {
      return "This link only works on this machine. Set Public URL to an https address under Settings → General before you send it to anyone else.";
    }
  } catch {
    return "Set Public URL under Settings → General.";
  }
  return null;
}
