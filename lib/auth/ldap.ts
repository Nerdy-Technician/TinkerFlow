export type LdapSettings = {
  url: string;
  bindDn: string;
  bindPassword: string;
  searchBase: string;
  userFilter: string;
  emailAttribute: string;
  nameAttribute: string;
  rejectUnauthorized: boolean;
};

export type LdapEntry = { dn: string; [attribute: string]: unknown };

export type LdapConnection = {
  bind: (dn: string, password: string) => Promise<void>;
  search: (base: string, filter: string, attributes: string[]) => Promise<LdapEntry[]>;
  unbind: () => Promise<void>;
};

const defaultFilter = "(|(mail={{username}})(uid={{username}})(sAMAccountName={{username}}))";

export function ldapSettings(env: Record<string, string | undefined> = process.env): LdapSettings | null {
  if (!env.LDAP_URL || !env.LDAP_SEARCH_BASE) return null;
  return {
    url: env.LDAP_URL,
    bindDn: env.LDAP_BIND_DN ?? "",
    bindPassword: env.LDAP_BIND_PASSWORD ?? "",
    searchBase: env.LDAP_SEARCH_BASE,
    userFilter: env.LDAP_USER_FILTER || defaultFilter,
    emailAttribute: env.LDAP_EMAIL_ATTRIBUTE || "mail",
    nameAttribute: env.LDAP_NAME_ATTRIBUTE || "displayName",
    rejectUnauthorized: env.LDAP_TLS_REJECT_UNAUTHORIZED !== "false",
  };
}

export function escapeFilterValue(value: string) {
  return value.replace(/[\\*()\0]/g, (character) => `\\${character.charCodeAt(0).toString(16).padStart(2, "0")}`);
}

export function buildUserFilter(template: string, username: string) {
  return template.split("{{username}}").join(escapeFilterValue(username));
}

function firstString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  if (Buffer.isBuffer(value)) return value.toString("utf8");
  return undefined;
}

export async function authenticateLdap(
  input: { username: string; password: string },
  settings: LdapSettings,
  connect: () => LdapConnection,
): Promise<{ email: string; name?: string } | null> {
  const username = input.username.trim();
  if (!username || !input.password) return null;

  const service = connect();
  let entry: LdapEntry | undefined;
  try {
    if (settings.bindDn) await service.bind(settings.bindDn, settings.bindPassword);
    const entries = await service.search(settings.searchBase, buildUserFilter(settings.userFilter, username), [
      settings.emailAttribute,
      settings.nameAttribute,
    ]);
    if (entries.length !== 1) return null;
    entry = entries[0];
  } finally {
    await service.unbind().catch(() => undefined);
  }
  if (!entry?.dn) return null;

  const email = firstString(entry[settings.emailAttribute])?.trim().toLowerCase();
  if (!email) return null;

  const user = connect();
  try {
    await user.bind(entry.dn, input.password);
  } catch {
    return null;
  } finally {
    await user.unbind().catch(() => undefined);
  }
  return { email, name: firstString(entry[settings.nameAttribute]) };
}
