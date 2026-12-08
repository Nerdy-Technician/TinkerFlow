import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { workflows } from "@/lib/db/schema";
import { requireApiToken } from "@/lib/api/guard";

export async function GET(request: Request) {
  const token = await requireApiToken(request);
  if (!token) return Response.json({ error: "Send Authorization: Bearer tf_…" }, { status: 401 });
  const rows = await getDb()
    .select({ id: workflows.id, name: workflows.name, triggerType: workflows.triggerType, folder: workflows.folder, updatedAt: workflows.updatedAt })
    .from(workflows)
    .orderBy(desc(workflows.updatedAt));
  return Response.json({ workflows: rows });
}
