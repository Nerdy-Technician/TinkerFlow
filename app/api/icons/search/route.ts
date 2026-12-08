import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { searchIcons } from "@/lib/icons/catalog";
import { catalogIconUrl, type IconCatalog } from "@/lib/icons/validate";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const url = new URL(request.url);
  const source = url.searchParams.get("source");
  if (source !== "dashboard" && source !== "selfh") {
    return NextResponse.json({ error: "Choose Dashboard Icons or selfh.st." }, { status: 400 });
  }

  try {
    const icons = (await searchIcons(source, url.searchParams.get("q") ?? "")).flatMap((icon) => {
      try {
        return [{ ...icon, url: catalogIconUrl(icon.source as IconCatalog, icon.slug, icon.format) }];
      } catch {
        return [];
      }
    });
    return NextResponse.json({ icons });
  } catch (error) {
    const message = error instanceof Error ? error.message : "That catalog is unreachable.";
    return NextResponse.json({ icons: [], error: message });
  }
}
