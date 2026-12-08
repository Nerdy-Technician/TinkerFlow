import YAML from "yaml";

type Json = unknown;
export type TextFetcher = (url: string) => Promise<string>;

const maxFiles = 100;

function pointer(root: Json, fragment: string): { found: boolean; value: Json } {
  let current: Json = root;
  for (const raw of fragment.replace(/^#/, "").split("/").filter(Boolean)) {
    const part = decodeURIComponent(raw).replace(/~1/g, "/").replace(/~0/g, "~");
    if (current == null || typeof current !== "object" || !(part in current)) return { found: false, value: undefined };
    current = (current as Record<string, Json>)[part];
  }
  return { found: true, value: current };
}

export function hasExternalRefs(document: Json): boolean {
  const text = JSON.stringify(document);
  return /"\$ref":"(?!#)[^"]+"/.test(text);
}

// Inlines $refs that point at other files next to the root spec. Only same-origin files are fetched; refs back into the root document stay local.
export async function bundleExternalRefs(root: Json, rootUrl: string, fetchText: TextFetcher): Promise<Json> {
  const origin = new URL(rootUrl).origin;
  const files = new Map<string, Promise<Json>>([[new URL(rootUrl).href, Promise.resolve(root)]]);
  const load = (url: string): Promise<Json> => {
    const cached = files.get(url);
    if (cached) return cached;
    if (new URL(url).origin !== origin) throw new Error(`Refusing to follow a $ref to another site: ${url}`);
    if (files.size >= maxFiles) throw new Error(`The spec references more than ${maxFiles} files`);
    const pending = fetchText(url).then((text) => YAML.parse(text, { maxAliasCount: -1 }) as Json);
    files.set(url, pending);
    return pending;
  };
  const rootHref = new URL(rootUrl).href;

  const walk = async (node: Json, base: string, stack: string[]): Promise<Json> => {
    if (Array.isArray(node)) {
      const items: Json[] = [];
      for (const item of node) items.push(await walk(item, base, stack));
      return items;
    }
    if (!node || typeof node !== "object") return node;
    const record = node as Record<string, Json>;
    if (typeof record.$ref === "string") {
      const [file, fragment = ""] = record.$ref.split("#");
      const target = file ? new URL(file, base).href : base;
      if (target === rootHref) return { $ref: `#${fragment}` };
      const key = `${target}#${fragment}`;
      if (stack.includes(key)) return { description: `Circular reference ${record.$ref}` };
      const resolved = pointer(await load(target), fragment);
      if (!resolved.found) return { description: `Missing reference ${record.$ref}` };
      return walk(resolved.value, target, [...stack, key]);
    }
    const result: Record<string, Json> = {};
    for (const [key, value] of Object.entries(record)) result[key] = await walk(value, base, stack);
    return result;
  };
  return walk(root, rootHref, []);
}
