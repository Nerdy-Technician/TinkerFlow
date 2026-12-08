import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { openSecret, sealSecret, type AuthConfig } from "@/lib/credentials/store";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";
import { buildAuthorizeUrl, pkcePair } from "@/lib/oauth/code";
import { oauthCallbackUrl, oauthCookie } from "@/lib/oauth/cookie";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = resolvePublicUrl((await getSettings()).publicUrl);
  const user = await currentUser();
  if (!hasRole(user.role, "editor")) return NextResponse.redirect(new URL("/integrations", origin));

  const { id } = await params;
  const back = new URL(`/integrations/${id}`, origin);
  const [integration] = await getDb().select().from(integrations).where(eq(integrations.id, id));
  const config = (integration?.authConfig ?? {}) as AuthConfig;
  if (!integration || integration.authType !== "oauth2_authorization_code" || !config.authorizeUrl || !config.clientId) {
    back.searchParams.set("error", "Save the authorize URL, token URL, client id, and client secret first.");
    return NextResponse.redirect(back);
  }
  if (!openSecret(integration.secretCiphertext).clientSecret) {
    back.searchParams.set("error", "Save the client secret first.");
    return NextResponse.redirect(back);
  }

  const state = randomBytes(24).toString("base64url");
  const { verifier, challenge } = pkcePair();
  let location: string;
  try {
    location = buildAuthorizeUrl({
      authorizeUrl: config.authorizeUrl,
      clientId: config.clientId,
      redirectUri: oauthCallbackUrl(origin),
      scope: config.scope,
      state,
      challenge,
    });
  } catch (error) {
    back.searchParams.set("error", error instanceof Error ? error.message : "The authorize URL is not valid.");
    return NextResponse.redirect(back);
  }

  const response = NextResponse.redirect(location);
  response.cookies.set(oauthCookie.name, sealSecret({ state, verifier, integrationId: id })!, oauthCookie.options(origin));
  return response;
}
