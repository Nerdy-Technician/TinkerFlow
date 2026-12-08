export function resolvePublicUrl(configured: string): string {
  const raw = configured.trim() || process.env.AUTH_URL || "http://localhost:3000";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "http://localhost:3000";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "http://localhost:3000";
  return url.origin;
}

export function publicUrlReadyForOutside(url: string): { ok: boolean; detail: string } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, detail: "Set a public URL under General, or AUTH_URL in the environment." };
  }
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "::1";
  if (parsed.protocol === "https:") return { ok: true, detail: "OIDC and webhooks can use this URL from outside your LAN." };
  if (local) return { ok: true, detail: "localhost is fine on this machine. OIDC and webhooks from outside your LAN need https. Set that URL under General or AUTH_URL." };
  return { ok: false, detail: "This URL is plain http on a host other than localhost. OIDC and webhooks from outside your LAN need https." };
}
