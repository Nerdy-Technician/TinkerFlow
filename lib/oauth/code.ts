import { createHash, randomBytes } from "node:crypto";

export type OAuthTokens = { accessToken: string; refreshToken?: string; expiresAt?: number };

export function pkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function buildAuthorizeUrl(options: {
  authorizeUrl: string;
  clientId: string;
  redirectUri: string;
  scope?: string;
  state: string;
  challenge: string;
}): string {
  const url = new URL(options.authorizeUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Authorize URL must be http or https.");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", options.clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("state", options.state);
  url.searchParams.set("code_challenge", options.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (options.scope) url.searchParams.set("scope", options.scope);
  return url.toString();
}

export function parseTokenResponse(payload: unknown, now: number, previousRefreshToken?: string): OAuthTokens {
  const body = (payload ?? {}) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || !body.access_token) throw new Error("Token response did not include access_token");
  const expiresIn = Number(body.expires_in);
  return {
    accessToken: body.access_token,
    refreshToken: typeof body.refresh_token === "string" && body.refresh_token ? body.refresh_token : previousRefreshToken,
    expiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? now + expiresIn * 1000 : undefined,
  };
}

export function needsRefresh(tokens: { expiresAt?: number; refreshToken?: string }, now: number, skewMs = 60_000) {
  return Boolean(tokens.refreshToken && tokens.expiresAt && tokens.expiresAt - skewMs <= now);
}
