import { decryptSecret, encryptSecret } from "./crypto";
import type { IntegrationAuth } from "../runner/execute";

export type AuthType = IntegrationAuth["type"];

export type AuthConfig = {
  header?: string;
  username?: string;
  tokenUrl?: string;
  authorizeUrl?: string;
  clientId?: string;
  scope?: string;
  // Some providers, such as Pax8, want an audience on the client-credentials token request.
  audience?: string;
};

export function credentialsKey(): string {
  const key = process.env.CREDENTIALS_KEY;
  if (!key) throw new Error("CREDENTIALS_KEY is not set");
  return key;
}

export function sealSecret(secret: Record<string, string> | null): string | null {
  if (!secret) return null;
  return encryptSecret(JSON.stringify(secret), credentialsKey());
}

export function openSecret(ciphertext: string | null): Record<string, string> {
  if (!ciphertext) return {};
  return JSON.parse(decryptSecret(ciphertext, credentialsKey())) as Record<string, string>;
}

export function toRunAuth(authType: string, authConfig: AuthConfig, secret: Record<string, string>): IntegrationAuth {
  if (authType === "apiKey") {
    return { type: "apiKey", header: authConfig.header || "X-API-Key", secret: secret.secret || "" };
  }
  if (authType === "basic") {
    return { type: "basic", username: authConfig.username || "", password: secret.password || "" };
  }
  if (authType === "bearer") {
    return { type: "bearer", token: secret.token || "" };
  }
  if (authType === "oauth2_client_credentials") {
    return {
      type: "oauth2_client_credentials",
      tokenUrl: authConfig.tokenUrl || "",
      clientId: authConfig.clientId || "",
      clientSecret: secret.clientSecret || "",
      scope: authConfig.scope || undefined,
      audience: authConfig.audience || undefined,
    };
  }
  if (authType === "oauth2_authorization_code") {
    const expiresAt = Number(secret.expiresAt);
    return {
      type: "oauth2_authorization_code",
      tokenUrl: authConfig.tokenUrl || "",
      clientId: authConfig.clientId || "",
      clientSecret: secret.clientSecret || "",
      accessToken: secret.accessToken || "",
      refreshToken: secret.refreshToken || undefined,
      expiresAt: Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : undefined,
    };
  }
  return { type: "none" };
}

export function withTokens(secret: Record<string, string>, tokens: { accessToken: string; refreshToken?: string; expiresAt?: number }) {
  return {
    ...secret,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken ?? "",
    expiresAt: tokens.expiresAt ? String(tokens.expiresAt) : "",
  };
}
