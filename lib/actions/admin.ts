"use server";

import { and, count, eq, isNull, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { hashPassword } from "../auth/login";
import { asRole, checkUserChange, isRole, type UserChange } from "../auth/roles";
import { refsAllowed } from "../auth/scope";
import { requireRole } from "../auth/session";
import { refsNeedFullAccess } from "../secrets/refs";
import { getDb } from "../db/client";
import { runs, users, variables } from "../db/schema";
import { sealSecret } from "../credentials/store";
import { saveSettings } from "../settings/store";
import { normalizeDomains, type InstanceSettings } from "../settings/values";
import { sealVariable, variableNamePattern } from "../variables/store";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function back(path: string, kind: "notice" | "error", message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

async function activeAdmins() {
  const [row] = await getDb()
    .select({ value: count() })
    .from(users)
    .where(and(eq(users.role, "admin"), isNull(users.disabledAt)));
  return Number(row?.value ?? 0);
}

async function changeUser(formData: FormData, change: UserChange, apply: (id: string) => Promise<string>) {
  const actor = await requireRole("admin");
  const id = text(formData, "id");
  const [target] = await getDb().select().from(users).where(eq(users.id, id));
  if (!target) back("/settings/users", "error", "That user no longer exists.");
  const problem = checkUserChange({
    actorId: actor.id,
    target: { id: target.id, role: asRole(target.role), disabled: Boolean(target.disabledAt) },
    activeAdmins: await activeAdmins(),
    change,
  });
  if (problem) back("/settings/users", "error", problem);
  const notice = await apply(target.id);
  await recordAudit(actor.email, `user.${change.kind === "role" ? "role_changed" : change.kind === "password" ? "password_reset" : change.kind + "d"}`, target.email, change.kind === "role" ? { from: target.role, to: change.role } : {});
  revalidatePath("/settings/users");
  back("/settings/users", "notice", notice.replace("{email}", target.email));
}

export async function createUser(formData: FormData) {
  const actor = await requireRole("admin");
  const email = text(formData, "email").toLowerCase();
  const name = text(formData, "name");
  const role = text(formData, "role");
  const password = String(formData.get("password") ?? "");
  if (!emailPattern.test(email)) back("/settings/users", "error", "Enter a valid email address.");
  if (!isRole(role)) back("/settings/users", "error", "Choose a role.");
  if (password && password.length < 10) back("/settings/users", "error", "Passwords need at least 10 characters.");
  const db = getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing) back("/settings/users", "error", `${email} already has an account.`);
  await db.insert(users).values({
    email,
    name: name || null,
    role,
    authSource: password ? "local" : "external",
    passwordHash: password ? await hashPassword(password) : null,
  });
  await recordAudit(actor.email, "user.created", email, { role, local: Boolean(password) });
  revalidatePath("/settings/users");
  back("/settings/users", "notice", password ? `Added ${email}. Share the password with them directly.` : `Added ${email}. They sign in through your directory or identity provider.`);
}

export async function setUserRole(formData: FormData) {
  const role = text(formData, "role");
  if (!isRole(role)) back("/settings/users", "error", "Choose a role.");
  await changeUser(formData, { kind: "role", role }, async (id) => {
    await getDb().update(users).set({ role }).where(eq(users.id, id));
    return `{email} is now ${role}.`;
  });
}

export async function setUserDisabled(formData: FormData) {
  const disable = formData.get("disable") === "1";
  await changeUser(formData, { kind: disable ? "disable" : "enable" }, async (id) => {
    await getDb().update(users).set({ disabledAt: disable ? new Date() : null }).where(eq(users.id, id));
    return disable ? "{email} is disabled and signed out on their next request." : "{email} can sign in again.";
  });
}

export async function resetUserPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 10) back("/settings/users", "error", "Passwords need at least 10 characters.");
  await changeUser(formData, { kind: "password" }, async (id) => {
    await getDb().update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, id));
    return "Set a new password for {email}.";
  });
}

export async function deleteUser(formData: FormData) {
  await changeUser(formData, { kind: "delete" }, async (id) => {
    await getDb().delete(users).where(eq(users.id, id));
    return "Deleted {email}.";
  });
}

export async function saveGeneralSettings(formData: FormData) {
  const actor = await requireRole("admin");
  const days = Number(text(formData, "runRetentionDays"));
  if (!Number.isInteger(days) || days < 0 || days > 3650) back("/settings/general", "error", "Retention is a whole number of days from 0 to 3650.");
  const publicUrl = text(formData, "publicUrl");
  if (publicUrl) {
    try {
      const url = new URL(publicUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") back("/settings/general", "error", "The public URL must start with http or https.");
    } catch {
      back("/settings/general", "error", "The public URL is not a valid URL.");
    }
  }
  const email = text(formData, "failureNotifyEmail");
  if (email && !emailPattern.test(email)) back("/settings/general", "error", "Failure mail needs a valid address, or leave it empty.");
  const saved = await saveSettings({
    instanceName: text(formData, "instanceName"),
    runRetentionDays: days,
    publicUrl,
    aiModel: text(formData, "aiModel"),
    failureNotifyEmail: email,
    failureNotifyCredentialId: text(formData, "failureNotifyCredentialId"),
    failureChannel: text(formData, "failureChannel"),
    failureChannelUrl: text(formData, "failureChannelUrl"),
    gelfUrl: text(formData, "gelfUrl"),
  });
  await recordAudit(actor.email, "settings.general_updated", "", { instanceName: saved.instanceName, runRetentionDays: saved.runRetentionDays, publicUrl: saved.publicUrl });
  revalidatePath("/", "layout");
  back("/settings/general", "notice", "Saved.");
}

// Each section of Settings → Authentication saves only its own fields.
export async function saveAuthSettings(formData: FormData) {
  const actor = await requireRole("admin");
  const section = text(formData, "section");
  const on = (key: string) => formData.get(key) === "on";
  let patch: Partial<InstanceSettings>;
  if (section === "local") {
    patch = { allowLocalSignIn: on("allowLocalSignIn"), blockLocalAdmins: on("blockLocalAdmins"), requireTwoFactor: on("requireTwoFactor") };
  } else if (section === "newUsers") {
    const role = text(formData, "externalDefaultRole");
    if (!isRole(role)) back("/settings/authentication", "error", "Choose a default role.");
    if (role === "admin") back("/settings/authentication", "error", "New directory and SSO users can't start as admins. Promote them from Users.");
    patch = { externalAutoCreate: on("externalAutoCreate"), externalDefaultRole: role, allowedEmailDomains: normalizeDomains(text(formData, "allowedEmailDomains")) };
  } else if (section === "approvals") {
    patch = { approvalsNeedSignIn: on("approvalsNeedSignIn") };
  } else {
    back("/settings/authentication", "error", "Nothing to save.");
  }
  await saveSettings(patch);
  await recordAudit(actor.email, "settings.auth_updated", section, patch as Record<string, unknown>);
  back("/settings/authentication", "notice", "Saved.");
}

export async function saveConnectionSettings(formData: FormData) {
  const actor = await requireRole("admin");
  const section = text(formData, "section");
  const current = await saveSettings({});
  if (section === "oidc") {
    const secret = String(formData.get("oidcClientSecret") ?? "");
    await saveSettings({
      oidcIssuer: text(formData, "oidcIssuer"),
      oidcClientId: text(formData, "oidcClientId"),
      oidcClientSecretCiphertext: secret ? sealSecret({ secret }) || current.oidcClientSecretCiphertext : current.oidcClientSecretCiphertext,
    });
  } else if (section === "ldap") {
    const password = String(formData.get("ldapBindPassword") ?? "");
    await saveSettings({
      ldapUrl: text(formData, "ldapUrl"),
      ldapBindDn: text(formData, "ldapBindDn"),
      ldapBindPasswordCiphertext: password ? sealSecret({ secret: password }) || current.ldapBindPasswordCiphertext : current.ldapBindPasswordCiphertext,
      ldapSearchBase: text(formData, "ldapSearchBase"),
      ldapUserFilter: text(formData, "ldapUserFilter"),
    });
  } else {
    back("/settings/authentication", "error", "Nothing to save.");
  }
  await recordAudit(actor.email, "settings.connections_updated", section, {});
  back("/settings/authentication", "notice", `Saved. Restart TinkerFlow to start using ${section === "oidc" ? "OpenID Connect" : "LDAP"} if it wasn't on already.`);
}

export async function saveVariable(formData: FormData) {
  const actor = await requireRole("editor");
  const id = text(formData, "id");
  const name = text(formData, "name");
  const description = text(formData, "description");
  const secret = formData.get("secret") === "on";
  const value = String(formData.get("value") ?? "");
  if (!variableNamePattern.test(name)) back("/settings/variables", "error", "Names start with a letter or underscore, then letters, digits, or underscores.");
  if (!(await refsAllowed(actor, { value }))) back("/settings/variables", "error", refsNeedFullAccess);
  const db = getDb();
  const [clash] = await db.select({ id: variables.id }).from(variables).where(eq(variables.name, name));
  if (clash && clash.id !== id) back("/settings/variables", "error", `A variable named ${name} already exists.`);

  if (id) {
    const [existing] = await db.select().from(variables).where(eq(variables.id, id));
    if (!existing) back("/settings/variables", "error", "That variable no longer exists.");
    const keepSecret = secret && existing.secret && value === "";
    await db
      .update(variables)
      .set({
        name,
        description,
        secret,
        value: secret ? null : value,
        valueCiphertext: secret ? (keepSecret ? existing.valueCiphertext : sealVariable(value)) : null,
        updatedAt: new Date(),
      })
      .where(eq(variables.id, id));
    await recordAudit(actor.email, "variable.updated", name, { secret, valueChanged: !keepSecret });
  } else {
    await db.insert(variables).values({ name, description, secret, value: secret ? null : value, valueCiphertext: secret ? sealVariable(value) : null });
    await recordAudit(actor.email, "variable.created", name, { secret });
  }
  revalidatePath("/settings/variables");
  back("/settings/variables", "notice", `Saved ${name}. Use it as {{vars.${name}}}.`);
}

export async function deleteVariable(formData: FormData) {
  const actor = await requireRole("editor");
  const [gone] = await getDb().delete(variables).where(eq(variables.id, text(formData, "id"))).returning({ name: variables.name });
  if (gone) await recordAudit(actor.email, "variable.deleted", gone.name);
  revalidatePath("/settings/variables");
  back("/settings/variables", "notice", gone ? `Deleted ${gone.name}.` : "Already gone.");
}

export async function pruneRunsNow(formData: FormData) {
  const actor = await requireRole("admin");
  const days = Number(formData.get("days"));
  if (!Number.isInteger(days) || days < 1) back("/settings/system", "error", "Set a retention period first.");
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const removed = await getDb().delete(runs).where(lt(runs.createdAt, cutoff)).returning({ id: runs.id });
  await recordAudit(actor.email, "runs.pruned", "", { days, removed: removed.length });
  back("/settings/system", "notice", `Removed ${removed.length} ${removed.length === 1 ? "run" : "runs"} older than ${days} days.`);
}
