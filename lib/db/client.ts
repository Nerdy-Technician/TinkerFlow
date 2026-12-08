import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

let database: PostgresJsDatabase<typeof schema> | null = null;
let connection: Sql | null = null;

export function getSql(): Sql {
  if (connection) return connection;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
  connection = postgres(databaseUrl, { max: 10 });
  return connection;
}

export function getDb() {
  if (database) return database;
  database = drizzle(getSql(), { schema });
  return database;
}
