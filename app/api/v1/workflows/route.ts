import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { requireApiToken } from "@/lib/api/guard";
import { tenantFilter } from "@/lib/auth/scope";

export async function GET(request: Request) {
  const caller = await requireApiToken(request, "read");
  if (caller instanceof Response) return caller;
  const rows = await getDb()
    .select({ id: workflows.id, name: workflows.name, triggerType: workflows.triggerType, folder: workflows.folder, updatedAt: workflows.updatedAt })
    .from(workflows)
    .where(tenantFilter(caller.scope, workflows.tenantId))
    .orderBy(desc(workflows.updatedAt));
  return Response.json({ workflows: rows });
}
