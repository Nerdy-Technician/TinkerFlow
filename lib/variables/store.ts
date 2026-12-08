import { asc } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "../credentials/crypto";
import { credentialsKey } from "../credentials/store";
import { getDb } from "../db/client";
import { variables } from "../db/schema";

export const variableNamePattern = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;

export function sealVariable(value: string): string {
  return encryptSecret(value, credentialsKey());
}

export async function loadRunVariables(): Promise<{ vars: Record<string, string>; secretValues: string[] }> {
  const rows = await getDb().select().from(variables).orderBy(asc(variables.name));
  const vars: Record<string, string> = {};
  const secretValues: string[] = [];
  for (const row of rows) {
    if (row.secret) {
      const value = row.valueCiphertext ? decryptSecret(row.valueCiphertext, credentialsKey()) : "";
      vars[row.name] = value;
      if (value) secretValues.push(value);
    } else {
      vars[row.name] = row.value ?? "";
    }
  }
  return { vars, secretValues };
}
