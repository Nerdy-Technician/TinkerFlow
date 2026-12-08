import { eq, isNotNull } from "drizzle-orm";
import { recordAudit } from "../audit";
import { getDb } from "../db/client";
import { credentials, integrations, tenantVariables, users, variables } from "../db/schema";
import { rotateRows } from "./crypto";

type Counts = Record<"credentials" | "integrations" | "variables" | "tenantVariables" | "twoFactor", number>;

// Moves every encrypted value from the old key to the new one in a single
// transaction: either all of them move or none do.
export async function rotateAll(from: { key: string; previous?: string }, to: string): Promise<Counts> {
  const counts = await getDb().transaction(async (tx) => {
    const credentialRows = rotateRows(
      (await tx.select({ id: credentials.id, ciphertext: credentials.secretCiphertext }).from(credentials).where(isNotNull(credentials.secretCiphertext))) as { id: string; ciphertext: string }[],
      from,
      to,
    );
    const integrationRows = rotateRows(
      (await tx.select({ id: integrations.id, ciphertext: integrations.secretCiphertext }).from(integrations).where(isNotNull(integrations.secretCiphertext))) as { id: string; ciphertext: string }[],
      from,
      to,
    );
    const variableRows = rotateRows(
      (await tx.select({ id: variables.id, ciphertext: variables.valueCiphertext }).from(variables).where(isNotNull(variables.valueCiphertext))) as { id: string; ciphertext: string }[],
      from,
      to,
    );
    const tenantRows = rotateRows(
      (await tx.select({ id: tenantVariables.id, ciphertext: tenantVariables.valueCiphertext }).from(tenantVariables).where(isNotNull(tenantVariables.valueCiphertext))) as { id: string; ciphertext: string }[],
      from,
      to,
    );
    const twoFactorRows = rotateRows(
      (await tx.select({ id: users.id, ciphertext: users.totpSecretCiphertext }).from(users).where(isNotNull(users.totpSecretCiphertext))) as { id: string; ciphertext: string }[],
      from,
      to,
    );
    for (const row of twoFactorRows) await tx.update(users).set({ totpSecretCiphertext: row.ciphertext }).where(eq(users.id, row.id));
    for (const row of credentialRows) await tx.update(credentials).set({ secretCiphertext: row.ciphertext }).where(eq(credentials.id, row.id));
    for (const row of integrationRows) await tx.update(integrations).set({ secretCiphertext: row.ciphertext }).where(eq(integrations.id, row.id));
    for (const row of variableRows) await tx.update(variables).set({ valueCiphertext: row.ciphertext }).where(eq(variables.id, row.id));
    for (const row of tenantRows) await tx.update(tenantVariables).set({ valueCiphertext: row.ciphertext }).where(eq(tenantVariables.id, row.id));
    return { credentials: credentialRows.length, integrations: integrationRows.length, variables: variableRows.length, tenantVariables: tenantRows.length, twoFactor: twoFactorRows.length };
  });
  await recordAudit("cli", "keys.rotated", "", counts);
  return counts;
}
