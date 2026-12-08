import { eq, count } from "drizzle-orm";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { recordAudit } from "../audit";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { getSettings } from "../settings/store";
import { decideExternalSignIn } from "../settings/values";
import { authenticateLdap, ldapSettings } from "./ldap";
import { ldaptsConnection } from "./ldap-client";
import {
  clearLimit,
  hit,
  LOGIN_LIMIT,
  LOGIN_WINDOW_MS,
} from "../security/limits";
import { LockedError, withLockout, type Limiter } from "./lockout";
import { openSecret } from "../credentials/store";
import { httpsPicture } from "./avatar";
import { spendRecoveryCode, verifyTotp } from "./totp";
import { isOidcConfigured, signInOrBootstrap } from "./login";

class SignInRefused extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

async function countUsers() {
  const [row] = await getDb().select({ value: count() }).from(users);
  return Number(row?.value ?? 0);
}

// Ten sign-in attempts for one name in 15 minutes without a full success lock that name for the rest of the window.
function loginLimiter(source: string): Limiter {
  return {
    limit: LOGIN_LIMIT,
    hit: (bucket) => hit(bucket, LOGIN_LIMIT, LOGIN_WINDOW_MS),
    clear: clearLimit,
    onLocked: (login) =>
      recordAudit(login, "auth.locked", login, {
        source,
        minutes: LOGIN_WINDOW_MS / 60_000,
      }),
  };
}

async function guarded<T>(
  login: string,
  source: string,
  attempt: () => Promise<T | null>,
): Promise<T | null> {
  try {
    return await withLockout(login, loginLimiter(source), attempt);
  } catch (error) {
    if (error instanceof LockedError) throw new SignInRefused("locked");
    throw error;
  }
}

async function markLogin(email: string, source: string) {
  await getDb()
    .update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.email, email));
  await recordAudit(email, "auth.sign_in", email, { source });
}

async function provisionExternal(input: {
  email: string;
  name?: string | null;
  source: "ldap" | "oidc";
  picture?: string | null;
}): Promise<string | null> {
  const email = input.email.trim().toLowerCase();
  const db = getDb();
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.email, email));
  const decision = decideExternalSignIn({
    email,
    existing: existing ? { disabled: Boolean(existing.disabledAt) } : null,
    userCount: existing ? 1 : await countUsers(),
    settings: await getSettings(),
  });
  if (!decision.allow) {
    await recordAudit(email, "auth.sign_in_refused", email, {
      source: input.source,
      reason: decision.reason,
    });
    return decision.reason;
  }
  const picture = httpsPicture(input.picture);
  if (decision.create) {
    await db
      .insert(users)
      .values({
        email,
        name: input.name ?? null,
        role: decision.create.role,
        authSource: input.source,
        avatarUrl: picture,
      });
    await recordAudit(email, "user.created", email, {
      source: input.source,
      role: decision.create.role,
    });
  } else if (picture) {
    await db
      .update(users)
      .set({ avatarUrl: picture })
      .where(eq(users.email, email));
  }
  await markLogin(email, input.source);
  return null;
}

const providers: Provider[] = [
  Credentials({
    name: "Email",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
      code: { label: "Authentication code", type: "text" },
    },
    authorize: async (credentials) => {
      const email = String(credentials?.email ?? "");
      const password = String(credentials?.password ?? "");
      if (!email || !password) return null;
      const login = email.trim().toLowerCase();
      return guarded(login, "local", async () => {
        const db = getDb();
        const user = await signInOrBootstrap(
          { email, password },
          {
            countUsers,
            findByEmail: async (lookup) => {
              const [row] = await db
                .select()
                .from(users)
                .where(eq(users.email, lookup));
              if (!row?.passwordHash) return null;
              return { email: row.email, passwordHash: row.passwordHash };
            },
            createUser: async (created) => {
              await db
                .insert(users)
                .values({
                  email: created.email,
                  passwordHash: created.passwordHash,
                  role: "admin",
                  authSource: "local",
                });
              await recordAudit(created.email, "user.created", created.email, {
                source: "bootstrap",
                role: "admin",
              });
              return created;
            },
          },
        );
        if (!user) return null;
        const [row] = await db
          .select()
          .from(users)
          .where(eq(users.email, user.email));
        if (!row || row.disabledAt) throw new SignInRefused("disabled");
        const settings = await getSettings();
        if (row.role !== "admin" && !settings.allowLocalSignIn)
          throw new SignInRefused("local_off");
        if (
          row.role === "admin" &&
          settings.blockLocalAdmins &&
          process.env.TINKERFLOW_BREAK_GLASS !== "1"
        )
          throw new SignInRefused("local_off");
        if (row.totpEnabledAt && row.totpSecretCiphertext) {
          const code = String(credentials?.code ?? "").trim();
          if (!code) throw new SignInRefused("totp_required");
          const secret = openSecret(row.totpSecretCiphertext).secret ?? "";
          if (!verifyTotp(secret, code, Date.now())) {
            const remaining = spendRecoveryCode(row.recoveryCodes ?? [], code);
            if (!remaining) throw new SignInRefused("totp_wrong");
            await db
              .update(users)
              .set({ recoveryCodes: remaining })
              .where(eq(users.id, row.id));
            await recordAudit(row.email, "auth.recovery_code_used", row.email, {
              left: remaining.length,
            });
          }
        }
        await markLogin(user.email, "local");
        return { id: user.email, email: user.email };
      });
    },
  }),
];

const ldap = ldapSettings();
if (ldap) {
  providers.push(
    Credentials({
      id: "ldap",
      name: "Directory",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const login = String(credentials?.username ?? "")
          .trim()
          .toLowerCase();
        if (!login) return null;
        return guarded(login, "ldap", async () => {
          const result = await authenticateLdap(
            {
              username: String(credentials?.username ?? ""),
              password: String(credentials?.password ?? ""),
            },
            ldap,
            () => ldaptsConnection(ldap),
          ).catch((error: unknown) => {
            console.error(
              "LDAP sign-in failed",
              error instanceof Error ? error.message : error,
            );
            return null;
          });
          if (!result) return null;
          const refused = await provisionExternal({
            email: result.email,
            name: result.name,
            source: "ldap",
          });
          if (refused) throw new SignInRefused(refused);
          return {
            id: result.email,
            email: result.email.toLowerCase(),
            name: result.name,
          };
        });
      },
    }),
  );
}

if (
  isOidcConfigured({
    AUTH_OIDC_ISSUER: process.env.AUTH_OIDC_ISSUER,
    AUTH_OIDC_CLIENT_ID: process.env.AUTH_OIDC_CLIENT_ID,
    AUTH_OIDC_CLIENT_SECRET: process.env.AUTH_OIDC_CLIENT_SECRET,
  })
) {
  providers.push({
    id: "oidc",
    name: "OIDC",
    type: "oidc",
    issuer: process.env.AUTH_OIDC_ISSUER,
    clientId: process.env.AUTH_OIDC_CLIENT_ID,
    clientSecret: process.env.AUTH_OIDC_CLIENT_SECRET,
  });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  providers,
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== "oidc") return true;
      const email = user.email?.trim().toLowerCase();
      if (!email) return false;
      const refused = await provisionExternal({
        email,
        name: user.name,
        picture: user.image,
        source: "oidc",
      });
      return refused ? `/login?error=${refused}` : true;
    },
    jwt({ token, user }) {
      if (user?.email) token.email = user.email.toLowerCase();
      return token;
    },
    session({ session, token }) {
      if (typeof token.email === "string") session.user.email = token.email;
      return session;
    },
  },
});
