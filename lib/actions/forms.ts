"use server";

import { cookies, headers } from "next/headers";
import { clientIp, hit, PUBLIC_LIMIT, PUBLIC_WINDOW_MS } from "../security/limits";
import { randomBytes } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { getDb } from "../db/client";
import { runs, workflows } from "../db/schema";
import { collectFormBody } from "../forms/answers";
import { safeFormNext } from "../forms/access";
import { formDirectory, tenantNameFor } from "../forms/directory";
import { openForm } from "../forms/gate";
import { addMyRun, myRunsCookie } from "../forms/my-runs";
import { nextName } from "../workflows/names";
import type { FormField, FormOptions } from "../workflows/types";

export async function createForm() {
  const actor = await requireRole("editor");
  const db = getDb();
  const taken = await db.select({ name: workflows.name }).from(workflows).where(like(workflows.name, "New form%"));
  const name = nextName("New form", taken.map((row) => row.name));
  const [workflow] = await db
    .insert(workflows)
    .values({
      name,
      triggerType: "form",
      formFields: [{ key: "request", label: "Request", type: "textarea", required: true }],
      webhookToken: randomBytes(24).toString("base64url"),
    })
    .returning();
  if (!workflow) redirect("/forms?error=Could not create the form");
  await recordAudit(actor.email, "form.created", workflow.name, { id: workflow.id });
  redirect(`/workflows/${workflow.id}`);
}

export async function submitForm(token: string, formData: FormData) {
  const limited = await hit(`pub:${token}:${clientIp(await headers())}`, PUBLIC_LIMIT, PUBLIC_WINDOW_MS);
  if (!limited.allowed) redirect(`/f/${token}?error=${encodeURIComponent(`Too many submissions. Try again in ${limited.retryAfterSec} seconds.`)}`);
  const db = getDb();
  const [workflow] = await db.select().from(workflows).where(eq(workflows.webhookToken, token));
  if (!workflow || workflow.triggerType !== "form") redirect(`/f/${token}?error=This form is not published`);
  const gate = await openForm(workflow);
  if (gate.decision === "signin") redirect(`/login?next=${encodeURIComponent(safeFormNext(`/f/${token}`))}`);
  if (gate.decision !== "allow") redirect(`/f/${token}?error=${encodeURIComponent("You can't submit this form")}`);
  const fields = (Array.isArray(workflow.formFields) ? workflow.formFields : []) as FormField[];
  const options = (workflow.formOptions ?? {}) as FormOptions;
  const directory = await formDirectory(gate.user);
  const tenantName = await tenantNameFor(workflow.tenantId, gate.user?.id ?? null);
  const collected = await collectFormBody(fields, formData, {
    tenantName,
    users: directory.users.map((choice) => choice.value),
    tenants: directory.tenants.map((choice) => choice.value),
  });
  if (collected.error) redirect(`/f/${token}?error=${encodeURIComponent(collected.error)}`);
  const body = collected.body;
  if (fields.length === 0) body.input = String(formData.get("input") ?? "");
  const pickedTenant = fields.find((field) => field.type === "tenant" && field.key);
  const picked = pickedTenant ? body[pickedTenant.key] : undefined;
  const tenantId = (typeof picked === "string" ? picked : workflow.tenantId) || null;
  const [run] = await db.insert(runs).values({ workflowId: workflow.id, status: "queued", source: "form", startedBy: gate.user?.email ?? "", triggerPayload: { body }, tenantId }).returning();
  if (run) {
    const jar = await cookies();
    jar.set(myRunsCookie, addMyRun(jar.get(myRunsCookie)?.value, run.id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 90 });
  }
  if (options.wait && run) redirect(`/f/${token}/r/${run.id}`);
  const success = options.success?.trim() || `Submitted. Run ${run?.id ?? ""} is queued.`;
  redirect(`/f/${token}?notice=${encodeURIComponent(success)}`);
}
