import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { exportedBundle, exportedWorkflow } from "@/lib/workflows/exchange";
import { packWorkflows } from "@/lib/workflows/portable";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!hasRole(user.role, "viewer")) return new Response(null, { status: 403 });
  const { id } = await context.params;
  if (id === "export") return new Response(await exportedBundle(), { headers: jsonDownload("tinkerflow-workflows.json") });
  const workflow = await exportedWorkflow(id);
  if (!workflow) return new Response(null, { status: 404 });
  const filename = `${workflow.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workflow"}.json`;
  return new Response(packWorkflows([workflow]), { headers: jsonDownload(filename) });
}

function jsonDownload(filename: string) {
  return {
    "content-type": "application/json; charset=utf-8",
    "content-disposition": `attachment; filename="${filename}"`,
  };
}
