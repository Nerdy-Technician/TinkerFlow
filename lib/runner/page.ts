export function nextPageUrl(body: unknown, linkHeader: string | null, current: URL): string | null {
  const link = linkHeader?.match(/<([^>]+)>;\s*rel="?next"?/i)?.[1];
  if (link) return new URL(link, current).toString();
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  for (const key of ["next", "next_page", "nextPage", "next_url"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return new URL(value, current).toString();
  }
  return null;
}

export type PageStyle = "link" | "page" | "offset" | "cursor";

export type PageRequest = {
  style?: PageStyle;
  size?: number;
  pageParam?: string;
  sizeParam?: string;
  offsetParam?: string;
  cursorParam?: string;
};

export function followingPage(body: unknown, linkHeader: string | null, current: URL, options: PageRequest = {}): string | null {
  const style = options.style ?? "link";
  const items = pageItems(body);
  const size = options.size && options.size > 0 ? options.size : 100;
  if (style === "link") return nextPageUrl(body, linkHeader, current);
  if (items.length === 0 || items.length < size) return null;
  const url = new URL(current.toString());
  if (style === "page") {
    const param = options.pageParam || "page";
    const sizeParam = options.sizeParam || "pageSize";
    const currentPage = Number(url.searchParams.get(param) || "1");
    url.searchParams.set(param, String((Number.isFinite(currentPage) && currentPage > 0 ? currentPage : 1) + 1));
    if (!url.searchParams.get(sizeParam)) url.searchParams.set(sizeParam, String(size));
    return url.toString();
  }
  if (style === "offset") {
    const param = options.offsetParam || "offset";
    const currentOffset = Number(url.searchParams.get(param) || "0");
    url.searchParams.set(param, String((Number.isFinite(currentOffset) ? currentOffset : 0) + items.length));
    const sizeParam = options.sizeParam || "limit";
    if (!url.searchParams.get(sizeParam)) url.searchParams.set(sizeParam, String(size));
    return url.toString();
  }
  const cursor = readCursor(body, options.cursorParam);
  if (!cursor) return null;
  const param = options.cursorParam || "cursor";
  if (url.searchParams.get(param) === cursor) return null;
  url.searchParams.set(param, cursor);
  return url.toString();
}

function readCursor(body: unknown, preferred?: string) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "";
  const record = body as Record<string, unknown>;
  const keys = [preferred, "nextCursor", "next_cursor", "cursor", "next"].filter((key): key is string => Boolean(key));
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim() && !value.startsWith("http") && !value.startsWith("/")) return value.trim();
  }
  return "";
}

export function pageItems(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== "object") return [body];
  const arrays = Object.values(body as Record<string, unknown>).filter(Array.isArray) as unknown[][];
  const longest = arrays.sort((left, right) => right.length - left.length)[0];
  return longest ?? [body];
}
