const MIN_SECRET = 3;

export function redactText(value: string, secrets: string[]): string {
  return secrets.reduce((text, secret) => (secret.length >= MIN_SECRET ? text.split(secret).join("***") : text), value);
}

// Copies the value with every string redacted. Object keys are left as they are.
export function redactValue(value: unknown, secrets: string[]): unknown {
  if (secrets.length === 0) return value;
  if (typeof value === "string") return redactText(value, secrets);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, secrets));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactValue(item, secrets)]));
  }
  return value;
}
