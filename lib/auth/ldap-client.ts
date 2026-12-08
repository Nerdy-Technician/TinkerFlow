import { Client } from "ldapts";
import type { LdapConnection, LdapSettings } from "./ldap";

export function ldaptsConnection(settings: LdapSettings): LdapConnection {
  const client = new Client({
    url: settings.url,
    timeout: 10_000,
    connectTimeout: 10_000,
    tlsOptions: { rejectUnauthorized: settings.rejectUnauthorized },
  });
  return {
    bind: (dn, password) => client.bind(dn, password),
    search: async (base, filter, attributes) => {
      const { searchEntries } = await client.search(base, { scope: "sub", filter, attributes, sizeLimit: 2 });
      return searchEntries;
    },
    unbind: () => client.unbind(),
  };
}
