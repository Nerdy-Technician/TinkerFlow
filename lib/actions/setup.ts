"use server";

import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { hasTwoFactor, requireRole } from "../auth/session";
import { saveSettings } from "../settings/store";

export async function saveSetupName(formData: FormData) {
  const actor = await requireRole("admin");
  const instanceName = String(formData.get("instanceName") ?? "").trim();
  const publicUrl = String(formData.get("publicUrl") ?? "").trim();
  const saved = await saveSettings({ instanceName, publicUrl });
  await recordAudit(actor.email, "settings.general_updated", "", { instanceName: saved.instanceName, source: "setup" });
  redirect("/setup?step=security");
}

export async function saveSetupSecurity(formData: FormData) {
  const actor = await requireRole("admin");
  const requireTwoFactor = formData.get("requireTwoFactor") === "on";
  // Requiring it before the admin has it would lock them into the enrolment screen.
  if (requireTwoFactor && !(await hasTwoFactor(actor.id))) {
    redirect(`/setup?step=security&error=${encodeURIComponent("Turn on two-factor for yourself before requiring it for everyone.")}`);
  }
  await saveSettings({ requireTwoFactor });
  await recordAudit(actor.email, "settings.auth_updated", "local", { requireTwoFactor, source: "setup" });
  redirect("/setup?step=apps");
}

export async function finishSetup() {
  const actor = await requireRole("admin");
  await saveSettings({ setupComplete: true });
  await recordAudit(actor.email, "settings.setup_finished", "");
  redirect("/workflows");
}
