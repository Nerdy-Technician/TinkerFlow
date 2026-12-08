import argon2 from "argon2";

export type LocalUser = {
  email: string;
  passwordHash: string;
};

export type UserStore = {
  countUsers: () => Promise<number>;
  findByEmail: (email: string) => Promise<LocalUser | null>;
  createUser: (user: LocalUser) => Promise<LocalUser>;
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

export async function signInOrBootstrap(
  input: { email: string; password: string },
  store: UserStore,
): Promise<{ email: string } | null> {
  const email = input.email.trim().toLowerCase();
  const existing = await store.findByEmail(email);
  if (existing) {
    const matches = await verifyPassword(input.password, existing.passwordHash);
    return matches ? { email: existing.email } : null;
  }
  if ((await store.countUsers()) > 0) return null;
  const created = await store.createUser({ email, passwordHash: await hashPassword(input.password) });
  return { email: created.email };
}

export function isOidcConfigured(env: {
  AUTH_OIDC_ISSUER?: string;
  AUTH_OIDC_CLIENT_ID?: string;
  AUTH_OIDC_CLIENT_SECRET?: string;
}): boolean {
  return Boolean(env.AUTH_OIDC_ISSUER && env.AUTH_OIDC_CLIENT_ID && env.AUTH_OIDC_CLIENT_SECRET);
}
