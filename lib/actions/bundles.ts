"use server";

import { eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "../audit";
import { requireRole } from "../auth/session";
import { findBundle } from "../bundles/catalog";
import { getDb } from "../db/client";
import { integrations, operations } from "../db/schema";
import { insertPortableWorkflow } from "../workflows/insert";

// Installs every workflow in a bundle into its own folder, wired to the installed apps.
export async function installBundle(slug: string) {
  const actor = await requireRole("editor");
  const bundle = findBundle(slug);
  if (!bundle) redirect("/workflows/bundles?error=Unknown bundle");
  const db = getDb();
  const refs = await db
    .select({ id: operations.id, app: integrations.catalogSlug, operationId: operations.operationId })
    .from(operations)
    .innerJoin(integrations, eq(operations.integrationId, integrations.id))
    .where(inArray(integrations.catalogSlug, bundle.apps));
  const installed = new Set(refs.map((ref) => ref.app));
  const missing = bundle.apps.filter((app) => !installed.has(app));
  if (missing.length > 0) redirect(`/workflows/bundles?error=${encodeURIComponent(`Install ${missing.join(", ")} from the app store first.`)}`);
  const folder = `Bundles / ${bundle.name}`;
  try {
    await db.transaction(async (tx) => {
      for (const workflow of bundle.workflows) {
        await insertPortableWorkflow(
          tx,
          workflow,
          refs.map((ref) => ({ id: ref.id, app: ref.app ?? "", operationId: ref.operationId })),
          { folder, tags: [`bundle:${bundle.slug}`] },
        );
      }
    });
  } catch (error) {
    redirect(`/workflows/bundles?error=${encodeURIComponent(error instanceof Error ? error.message : "Could not install that bundle")}`);
  }
  await recordAudit(actor.email, "bundle.installed", bundle.name, { slug, workflows: bundle.workflows.length });
  redirect(`/workflows?notice=${encodeURIComponent(`Installed ${bundle.name} into ${folder}. Check its setup notes before publishing.`)}`);
}
