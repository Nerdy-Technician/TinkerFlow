import postgres from "postgres";
import { isIP } from "node:net";
import { assertRemoteHost } from "./builtin";

export async function runSql(input: { connectionString: string; sql: string; params: unknown[]; allowPrivateNetwork: boolean }): Promise<unknown[]> {
  if (!input.connectionString) throw new Error("Add a database credential with a connection string.");
  if (!input.sql.trim()) throw new Error("Write a query.");
  if (input.sql.split(";").filter((part) => part.trim()).length > 1) throw new Error("Run one statement at a time.");
  const url = new URL(input.connectionString);
  const address = isIP(url.hostname) ? url.hostname : (await import("node:dns/promises")).lookup(url.hostname).then((result) => result.address);
  assertRemoteHost(url.hostname, await address, input.allowPrivateNetwork);
  const sql = postgres(input.connectionString, { max: 1, connect_timeout: 10, idle_timeout: 1 });
  try {
    const rows = await sql.unsafe(input.sql, input.params as never[]);
    return Array.from(rows).slice(0, 500);
  } finally {
    await sql.end({ timeout: 1 });
  }
}
