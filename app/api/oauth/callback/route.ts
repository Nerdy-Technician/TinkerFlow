import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { openSecret, sealSecret, withTokens, type AuthConfig } from "@/lib/credentials/store";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";
import { parseTokenResponse } from "@/lib/oauth/code";
import { oauthCallbackUrl, oauthCookie } from "@/lib/oauth/cookie";
import { resolvePublicUrl } from "@/lib/settings/public-url";
import { getSettings } from "@/lib/settings/store";
import { assertRequestAllowed } from "@/lib/runner/ssrf";

export async function GET(request: NextRequest) {
  const origin = resolvePublicUrl((await getSettings()).publicUrl);
  const user = await currentUser();
  if (!hasRole(user.role, "editor")) return NextResponse.redirect(new URL("/integrations", origin));

  const cookie = request.cookies.get(oauthCookie.name)?.value;
  let pending: Record<string, string> = {};
  try {
    pending = cookie ? openSecret(cookie) : {};
  } catch {
    pending = {};
  }
  const fail = (message: string) => {
    const target = new URL(pending.integrationId ? `/integrations/${pending.integrationId}` : "/integrations", origin);
    target.searchParams.set("error", message);
    const response = NextResponse.redirect(target);
    response.cookies.delete({ name: oauthCookie.name, path: "/api/oauth" });
    return response;
  };

  const params = request.nextUrl.searchParams;
  const state = params.get("state") ?? "";
  if (!pending.state || !sameText(state, pending.state)) return fail("The sign-in link expired or did not match. Try Connect again.");
  if (params.get("error")) return fail(`The provider refused: ${params.get("error_description") || params.get("error")}`);
  const code = params.get("code");
  if (!code) return fail("The provider did not return a code.");

  const db = getDb();
  const [integration] = await db.select().from(integrations).where(eq(integrations.id, pending.integrationId!));
  if (!integration || integration.authType !== "oauth2_authorization_code") return fail("This app no longer uses OAuth sign-in.");
  const config = (integration.authConfig ?? {}) as AuthConfig;
  const secret = openSecret(integration.secretCiphertext);
  if (!config.tokenUrl || !config.clientId || !secret.clientSecret) return fail("Save the token URL, client id, and client secret first.");

  let tokens;
  try {
    await assertRequestAllowed({ requestUrl: config.tokenUrl, baseUrl: config.tokenUrl, allowPrivateNetwork: integration.allowPrivateNetwork });
    const response = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: oauthCallbackUrl(origin),
        client_id: config.clientId,
        client_secret: secret.clientSecret,
        code_verifier: pending.verifier ?? "",
      }),
    });
    if (!response.ok) return fail(`The token request failed with HTTP ${response.status}.`);
    tokens = parseTokenResponse(await response.json(), Date.now());
  } catch (error) {
    return fail(error instanceof Error ? error.message : "The token request failed.");
  }

  await db
    .update(integrations)
    .set({ secretCiphertext: sealSecret(withTokens(secret, tokens)), updatedAt: new Date() })
    .where(eq(integrations.id, integration.id));

  const target = new URL(`/integrations/${integration.id}`, origin);
  target.searchParams.set("notice", tokens.refreshToken ? "Connected. TinkerFlow will refresh the token as needed." : "Connected. The provider did not send a refresh token, so you may need to reconnect when it expires.");
  const response = NextResponse.redirect(target);
  response.cookies.delete({ name: oauthCookie.name, path: "/api/oauth" });
  return response;
}

function sameText(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
