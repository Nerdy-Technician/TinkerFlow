import { mailApp } from "@/lib/relays/catalog";
import { mailMark } from "@/lib/relays/mark";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(id)) return new Response(null, { status: 404 });
  const app = mailApp(id);
  if (!app) return new Response(null, { status: 404 });
  return new Response(mailMark(app.name, app.color), {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
