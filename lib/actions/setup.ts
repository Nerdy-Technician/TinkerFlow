"use server";

import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { saveSettings } from "../settings/store";

export async function saveSetupName(formData: FormData) {
  const actor = await requireRole("admin");
  const instanceName = String(formData.get("instanceName") ?? "").trim();
  const publicUrl = String(formData.get("publicUrl") ?? "").trim();
  const saved = await saveSettings({ instanceName, publicUrl });
  await recordAudit(actor.email, "settings.general_updated", "", { instanceName: saved.instanceName, source: "setup" });
  redirect("/setup");
}

export async function finishSetup() {
  const actor = await requireRole("admin");
  await saveSettings({ setupComplete: true });
  await recordAudit(actor.email, "settings.setup_finished", "");
  redirect("/workflows");
}
