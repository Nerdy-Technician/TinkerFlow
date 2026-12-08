import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { requireApiToken } from "@/lib/api/guard";
import { workflowVisible } from "@/lib/auth/scope";

export async function GET(request: Request) {
  const caller = await requireApiToken(request, "read");
  if (caller instanceof Response) return caller;
  const rows = await getDb()
    .select({ id: workflows.id, name: workflows.name, triggerType: workflows.triggerType, folder: workflows.folder, updatedAt: workflows.updatedAt, tenantMode: workflows.tenantMode, tenantId: workflows.tenantId })
    .from(workflows)
    .orderBy(desc(workflows.updatedAt));
  const visible = rows.filter((row) => workflowVisible(caller.scope, row)).map((row) => ({ id: row.id, name: row.name, triggerType: row.triggerType, folder: row.folder, updatedAt: row.updatedAt }));
  return Response.json({ workflows: visible });
}
