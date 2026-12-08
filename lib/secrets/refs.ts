type Provider = "vault" | "infisical" | "bw";
export type SecretRef = { provider: Provider; path: string; field: string };
type Env = Record<string, string | undefined>;

const pattern = /^(vault|infisical|bw):\/\/([^#\s]+)#([^#\s]+)$/;

// A variable or credential field can hold a reference such as
// vault://secret/app#password instead of the value itself. The worker
// fetches it at run start, so the value never sits in TinkerFlow's database.
export function parseRef(value: string): SecretRef | null {
  const match = pattern.exec(value.trim());
  if (!match) return null;
  const path = match[2]!;
  // Each segment is a plain name, so a reference can't climb out of its path or add a query.
  if (path.split("/").some((segment) => !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(segment) || segment === "." || segment === "..")) return null;
  return { provider: match[1] as Provider, path, field: match[3]! };
}

export function containsRef(values: Record<string, string>): boolean {
  return Object.values(values).some((value) => parseRef(value) !== null);
}

// References are fetched with the worker's own provider token, which can read
// every customer's secrets, so only staff who aren't limited to tenants may save one.
export const refsNeedFullAccess = "Only staff who aren't limited to tenants can save a vault://, infisical:// or bw:// reference.";

async function readJson(response: Response, ref: string): Promise<Record<string, unknown>> {
  if (!response.ok) throw new Error(`${ref} could not be read (HTTP ${response.status}).`);
  return (await response.json()) as Record<string, unknown>;
}

async function fetchVault(ref: SecretRef, raw: string, fetchImpl: typeof fetch, env: Env): Promise<Record<string, unknown>> {
  if (!env.VAULT_ADDR || !env.VAULT_TOKEN) throw new Error(`${raw} needs VAULT_ADDR and VAULT_TOKEN on the worker.`);
  const [mount, ...rest] = ref.path.split("/");
  const url = `${env.VAULT_ADDR.replace(/\/$/, "")}/v1/${encodeURIComponent(mount!)}/data/${rest.map(encodeURIComponent).join("/")}`;
  const body = await readJson(await fetchImpl(url, { headers: { "X-Vault-Token": env.VAULT_TOKEN } }), raw);
  return ((body.data as { data?: Record<string, unknown> } | undefined)?.data ?? {}) as Record<string, unknown>;
}

async function fetchInfisical(ref: SecretRef, raw: string, fetchImpl: typeof fetch, env: Env): Promise<Record<string, unknown>> {
  if (!env.INFISICAL_TOKEN) throw new Error(`${raw} needs INFISICAL_TOKEN on the worker.`);
  const [project, environment, ...rest] = ref.path.split("/");
  if (!project || !environment) throw new Error(`${raw} should look like infisical://project/environment/path#KEY.`);
  const base = (env.INFISICAL_URL ?? "https://app.infisical.com").replace(/\/$/, "");
  const query = new URLSearchParams({ workspaceId: project, environment, secretPath: `/${rest.join("/")}` });
  const url = `${base}/api/v3/secrets/raw/${encodeURIComponent(ref.field)}?${query}`;
  const body = await readJson(await fetchImpl(url, { headers: { Authorization: `Bearer ${env.INFISICAL_TOKEN}` } }), raw);
  return { [ref.field]: (body.secret as { secretValue?: unknown } | undefined)?.secretValue };
}

async function fetchBitwarden(ref: SecretRef, raw: string, fetchImpl: typeof fetch, env: Env): Promise<Record<string, unknown>> {
  const base = (env.BW_SERVE_URL ?? "http://localhost:8087").replace(/\/$/, "");
  const body = await readJson(await fetchImpl(`${base}/object/item/${encodeURIComponent(ref.path)}`), raw);
  const item = (body.data ?? {}) as { login?: Record<string, unknown>; fields?: { name?: string; value?: unknown }[]; notes?: unknown };
  const fields: Record<string, unknown> = { ...(item.login ?? {}), notes: item.notes };
  for (const field of item.fields ?? []) if (field.name) fields[field.name] = field.value;
  return fields;
}

const fetchers = { vault: fetchVault, infisical: fetchInfisical, bw: fetchBitwarden };

export async function resolveRefs(values: Record<string, string>, fetchImpl: typeof fetch = fetch, env: Env = process.env): Promise<Record<string, string>> {
  const documents = new Map<string, Promise<Record<string, unknown>>>();
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    const ref = parseRef(value);
    if (!ref) {
      out[name] = value;
      continue;
    }
    const raw = value.trim();
    const documentKey = `${ref.provider}://${ref.path}${ref.provider === "infisical" ? `#${ref.field}` : ""}`;
    if (!documents.has(documentKey)) documents.set(documentKey, fetchers[ref.provider](ref, raw, fetchImpl, env));
    const document = await documents.get(documentKey)!;
    const field = document[ref.field];
    if (field == null || typeof field === "object") throw new Error(`${raw} has no field ${ref.field}.`);
    out[name] = String(field);
  }
  return out;
}
