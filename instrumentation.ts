export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { applyMigrations } = await import("./lib/db/migrate");
  await applyMigrations().catch((error: unknown) => console.error("migration failed", error));
  const { getSettings } = await import("./lib/settings/store");
  const { openSecret } = await import("./lib/credentials/store");
  const settings = await getSettings().catch(() => null);
  if (!settings) return;
  const fill = (key: string, value: string) => {
    if (!process.env[key] && value) process.env[key] = value;
  };
  fill("AUTH_URL", settings.publicUrl);
  fill("AI_MODEL", settings.aiModel);
  fill("AUTH_OIDC_ISSUER", settings.oidcIssuer);
  fill("AUTH_OIDC_CLIENT_ID", settings.oidcClientId);
  fill("LDAP_URL", settings.ldapUrl);
  fill("LDAP_BIND_DN", settings.ldapBindDn);
  fill("LDAP_SEARCH_BASE", settings.ldapSearchBase);
  fill("LDAP_USER_FILTER", settings.ldapUserFilter);
  if (!process.env.AUTH_OIDC_CLIENT_SECRET && settings.oidcClientSecretCiphertext) {
    const secret = openSecret(settings.oidcClientSecretCiphertext).secret;
    if (secret) process.env.AUTH_OIDC_CLIENT_SECRET = secret;
  }
  if (!process.env.LDAP_BIND_PASSWORD && settings.ldapBindPasswordCiphertext) {
    const secret = openSecret(settings.ldapBindPasswordCiphertext).secret;
    if (secret) process.env.LDAP_BIND_PASSWORD = secret;
  }
}
