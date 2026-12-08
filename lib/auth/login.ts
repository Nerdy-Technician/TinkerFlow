import argon2 from "argon2";

export type LocalUser = {
  email: string;
  passwordHash: string;
};

export type UserStore = {
  findByEmail: (email: string) => Promise<LocalUser | null>;
};

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Only signs in existing accounts. The first admin is created by the first-run wizard.
export async function signInLocal(input: { email: string; password: string }, store: UserStore): Promise<{ email: string } | null> {
  const existing = await store.findByEmail(input.email.trim().toLowerCase());
  if (!existing) return null;
  return (await verifyPassword(input.password, existing.passwordHash)) ? { email: existing.email } : null;
}

export function isOidcConfigured(env: {
  AUTH_OIDC_ISSUER?: string;
  AUTH_OIDC_CLIENT_ID?: string;
  AUTH_OIDC_CLIENT_SECRET?: string;
}): boolean {
  return Boolean(env.AUTH_OIDC_ISSUER && env.AUTH_OIDC_CLIENT_ID && env.AUTH_OIDC_CLIENT_SECRET);
}
