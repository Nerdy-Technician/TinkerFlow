import { eq } from "drizzle-orm";
import { decryptSecret } from "../credentials/crypto";
import { credentialsKey } from "../credentials/store";
import { getDb } from "../db/client";
import { tenantVariables, tenants } from "../db/schema";

export async function overlayTenantVariables(tenantId: string, vars: Record<string, string>, secretValues: string[]): Promise<void> {
  const db = getDb();
  const chain: string[] = [];
  const seen = new Set<string>();
  let current: string | null = tenantId;
  for (let depth = 0; depth < 8 && current && !seen.has(current); depth += 1) {
    seen.add(current);
    chain.push(current);
    const [row] = await db.select({ parentId: tenants.parentId }).from(tenants).where(eq(tenants.id, current));
    current = row?.parentId ?? null;
  }
  for (const id of chain.reverse()) {
    const rows = await db.select().from(tenantVariables).where(eq(tenantVariables.tenantId, id));
    for (const row of rows) {
      const value = row.secret ? (row.valueCiphertext ? decryptSecret(row.valueCiphertext, credentialsKey()) : "") : (row.value ?? "");
      vars[row.name] = value;
      if (row.secret && value) secretValues.push(value);
    }
  }
}
