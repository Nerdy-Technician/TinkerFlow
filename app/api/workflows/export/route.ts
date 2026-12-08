import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { exportedBundle } from "@/lib/workflows/exchange";

export async function GET() {
  const user = await currentUser();
  if (!hasRole(user.role, "viewer")) return new Response(null, { status: 403 });
  const body = await exportedBundle();
  return new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": "attachment; filename=tinkerflow-workflows.json",
    },
  });
}
