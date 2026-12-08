import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

export async function applyMigrations(databaseUrl = process.env.DATABASE_URL): Promise<void> {
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
  const sql = postgres(databaseUrl, { max: 1 });
  const drizzleDir = path.join(process.cwd(), "drizzle");
  const statements = readdirSync(drizzleDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .flatMap((name) =>
      readFileSync(path.join(drizzleDir, name), "utf8")
        .split(/;\s*\n/)
        .map((statement) => statement.trim())
        .filter(Boolean),
    );
  try {
    for (const statement of statements) await sql.unsafe(statement);
  } finally {
    await sql.end();
  }
}
