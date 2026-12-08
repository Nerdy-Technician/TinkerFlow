"use server";

import { headers } from "next/headers";
import { recordAudit } from "../audit";
import { signIn } from "../auth/config";
import { claimFirstAdmin, setupTokenMatches, validateFirstAdmin, type FirstAdminErrors } from "../auth/first-run";
import { firstAdminStore } from "../auth/first-run-db";
import { clientIp, hit, LOGIN_LIMIT, LOGIN_WINDOW_MS } from "../security/limits";

export type FirstRunState = { errors: FirstAdminErrors; values?: { name: string; email: string } } | null;

export async function createFirstAdmin(_previous: FirstRunState, formData: FormData): Promise<FirstRunState> {
  const field = (name: string) => String(formData.get(name) ?? "");
  const values = { name: field("name"), email: field("email") };

  // Guessing SETUP_TOKEN is limited the same way as guessing a password.
  const limit = await hit(`first-run:${clientIp(await headers())}`, LOGIN_LIMIT, LOGIN_WINDOW_MS);
  if (!limit.allowed) return { errors: { form: "Too many attempts. Try again in 15 minutes." }, values };
  if (!setupTokenMatches(process.env.SETUP_TOKEN, field("token"))) return { errors: { token: "That setup token isn't right. It's the SETUP_TOKEN value in this server's .env file." }, values };

  const checked = validateFirstAdmin({ ...values, password: field("password"), confirm: field("confirm") });
  if (!checked.ok) return { errors: checked.errors, values };

  const claimed = await claimFirstAdmin(checked.value, firstAdminStore);
  if (!claimed.ok) return { errors: { form: "An admin account already exists. Sign in instead." }, values };
  await recordAudit(claimed.email, "user.created", claimed.email, { source: "first-run", role: "admin" });

  // Signs the new admin straight in and carries on with the rest of setup.
  await signIn("credentials", { email: checked.value.email, password: checked.value.password, redirectTo: "/setup" });
  return null;
}
