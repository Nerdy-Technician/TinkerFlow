export function chooseHealthPath(document: unknown): string | null {
  const paths = document && typeof document === "object" ? (document as { paths?: Record<string, Record<string, { parameters?: { required?: boolean; in?: string }[] }> | undefined> }).paths : undefined;
  if (!paths) return null;
  let best: { path: string; score: number } | null = null;
  for (const [path, item] of Object.entries(paths)) {
    if (!item?.get || path.includes("{")) continue;
    const parameters = item.get.parameters ?? [];
    const needsInput = parameters.some((parameter) => parameter?.required && (parameter.in === "path" || parameter.in === "query"));
    const score = /\/system\/status$/i.test(path) ? 100 : /\/(health|ping)$/i.test(path) ? 80 : needsInput ? 0 : 10;
    if (score > 0 && (!best || score > best.score)) best = { path, score };
  }
  return best?.path ?? null;
}

export function joinBasePath(baseUrl: string, path: string): URL {
  const url = new URL(baseUrl);
  if (!path) return url;
  const prefix = url.pathname.replace(/\/$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  url.pathname = `${prefix}${suffix}`.replace(/\/{2,}/g, "/");
  url.search = "";
  url.hash = "";
  return url;
}
