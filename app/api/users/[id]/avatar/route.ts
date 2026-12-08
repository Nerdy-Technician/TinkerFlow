import { eq } from "drizzle-orm";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await currentUser();
  const { id } = await context.params;
  const [row] = await getDb().select({ mime: users.avatarMime, bytes: users.avatarBytes }).from(users).where(eq(users.id, id));
  if (!row?.bytes || !row.mime) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.bytes), {
    headers: { "content-type": row.mime, "cache-control": "private, max-age=60" },
  });
}
