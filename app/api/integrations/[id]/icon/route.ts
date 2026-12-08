import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth/config";
import { getDb } from "@/lib/db/client";
import { integrations } from "@/lib/db/schema";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response(null, { status: 401 });

  const { id } = await params;
  const [row] = await getDb()
    .select({ iconBytes: integrations.iconBytes, iconMime: integrations.iconMime })
    .from(integrations)
    .where(eq(integrations.id, id));
  if (!row?.iconBytes || !row.iconMime) return new Response(null, { status: 404 });

  const body = Buffer.isBuffer(row.iconBytes) ? row.iconBytes : Buffer.from(row.iconBytes);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": row.iconMime,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
