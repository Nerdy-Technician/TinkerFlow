type Json = unknown;

function pointer(root: Json, ref: string): { found: boolean; value: Json } {
  if (!ref.startsWith("#")) return { found: false, value: undefined };
  let current: Json = root;
  for (const raw of ref.slice(1).split("/").filter(Boolean)) {
    const part = decodeURIComponent(raw).replace(/~1/g, "/").replace(/~0/g, "~");
    if (current == null || typeof current !== "object" || !(part in current)) return { found: false, value: undefined };
    current = (current as Record<string, Json>)[part];
  }
  return { found: true, value: current };
}

// Resolves local $refs once each. A ref met again while it is still being resolved stays as {$ref}, so the result is never circular.
export function dereferenceLocal(root: Json): Json {
  const done = new Map<string, Json>();
  const resolving = new Set<string>();
  const resolveRef = (ref: string): Json => {
    if (done.has(ref)) return done.get(ref);
    if (resolving.has(ref)) return { $ref: ref };
    const target = pointer(root, ref);
    if (!target.found) return { description: `Missing reference ${ref}` };
    resolving.add(ref);
    const value = walk(target.value);
    resolving.delete(ref);
    done.set(ref, value);
    return value;
  };
  const walk = (node: Json): Json => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== "object") return node;
    const record = node as Record<string, Json>;
    if (typeof record.$ref === "string") {
      const resolved = resolveRef(record.$ref);
      const siblings = { ...record };
      delete siblings.$ref;
      if (Object.keys(siblings).length === 0 || !resolved || typeof resolved !== "object" || Array.isArray(resolved)) return resolved;
      return { ...(resolved as object), ...(walk(siblings) as object) };
    }
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, walk(value)]));
  };
  return walk(root);
}
