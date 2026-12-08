import { createHash, timingSafeEqual } from "node:crypto";
import { hashPassword } from "./login";
import { MIN_PASSWORD_LENGTH } from "./password-rules";

export { MIN_PASSWORD_LENGTH };

export type FirstAdminInput = { name: string; email: string; password: string; confirm: string };
export type FirstAdmin = { name: string; email: string; password: string };
export type FirstAdminErrors = Partial<Record<keyof FirstAdminInput | "token" | "form", string>>;

export function validateFirstAdmin(input: FirstAdminInput): { ok: true; value: FirstAdmin } | { ok: false; errors: FirstAdminErrors } {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const errors: FirstAdminErrors = {};
  if (!name) errors.name = "Enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
  if (input.password.length < MIN_PASSWORD_LENGTH) errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  else if (input.password !== input.confirm) errors.confirm = "The passwords don't match.";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: { name, email, password: input.password } };
}

// With SETUP_TOKEN set, only someone who knows it can create the first admin.
export function setupTokenMatches(expected: string | undefined, given: string): boolean {
  if (!expected) return true;
  const digest = (value: string) => createHash("sha256").update(value.trim()).digest();
  return timingSafeEqual(digest(expected), digest(given));
}

export type FirstAdminStore = {
  // Inserts the user only while there are no users at all, atomically. False when someone got there first.
  insertIfFirst: (user: { name: string; email: string; passwordHash: string }) => Promise<boolean>;
};

export async function claimFirstAdmin(admin: FirstAdmin, store: FirstAdminStore): Promise<{ ok: true; email: string } | { ok: false; reason: "taken" }> {
  const inserted = await store.insertIfFirst({ name: admin.name, email: admin.email, passwordHash: await hashPassword(admin.password) });
  return inserted ? { ok: true, email: admin.email } : { ok: false, reason: "taken" };
}
