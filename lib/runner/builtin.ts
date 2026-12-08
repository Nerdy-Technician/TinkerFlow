import { spawn } from "node:child_process";
import { evaluateCondition, type Condition } from "./condition";
import { isLinkLocalAddress, isMetadataAddress, isPrivateAddress } from "./ssrf";
import { runSandboxedJavaScript } from "./sandbox";
import { renderTemplate, type TemplateContext } from "./template";

export const builtinKinds = ["http", "code", "set", "filter", "map", "merge", "loop", "switch", "wait", "stop", "workflow", "email", "ssh", "sql", "ai"] as const;
export type BuiltinKind = (typeof builtinKinds)[number];

const MAX_ITEMS = 500;
const MAX_CODE = 16_000;

export function itemsFrom(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.slice(0, MAX_ITEMS);
  if (value == null || value === "") return [];
  throw new Error("The list has to be an array.");
}

export function branchNodes(edges: { from: string; to: string; port?: string }[], from: string, port: string): string[] {
  const blocked = new Set(port === "each" ? branchNodes(edges, from, "done") : []);
  const seen = new Set<string>();
  const queue = edges.filter((edge) => edge.from === from && (edge.port ?? "") === port).map((edge) => edge.to);
  while (queue.length > 0) {
    const key = queue.shift();
    if (!key || seen.has(key) || key === from || blocked.has(key)) continue;
    seen.add(key);
    for (const edge of edges) {
      if (edge.from === key) queue.push(edge.to);
    }
  }
  return [...seen];
}

export function orderNodes(keys: string[], edges: { from: string; to: string }[]): string[] {
  const set = new Set(keys);
  const incoming = new Map(keys.map((key) => [key, 0]));
  for (const edge of edges) {
    if (set.has(edge.from) && set.has(edge.to)) incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
  }
  const queue = keys.filter((key) => incoming.get(key) === 0);
  const ordered: string[] = [];
  while (queue.length > 0) {
    const key = queue.shift();
    if (!key) break;
    ordered.push(key);
    for (const edge of edges) {
      if (edge.from !== key || !set.has(edge.to)) continue;
      const next = (incoming.get(edge.to) ?? 1) - 1;
      incoming.set(edge.to, next);
      if (next === 0) queue.push(edge.to);
    }
  }
  return ordered.length === keys.length ? ordered : keys;
}

export function transformStep(kind: string, config: Record<string, unknown>, context: TemplateContext): unknown {
  if (kind === "set") return renderTemplate(config.values ?? {}, context);
  if (kind === "filter") {
    const items = itemsFrom(renderTemplate(config.items, context));
    const where = config.where as Condition | undefined;
    return items.filter((item) => evaluateCondition(where, { ...context, item }));
  }
  if (kind === "map") {
    const items = itemsFrom(renderTemplate(config.items, context));
    return items.map((item) => renderTemplate(config.as ?? {}, { ...context, item }));
  }
  if (kind === "merge") {
    const sources = Array.isArray(config.sources) ? config.sources.map(String) : [];
    const values = sources.map((key) => context.steps?.[key]?.json);
    if (config.mode === "concat") return values.flatMap((value) => (Array.isArray(value) ? value : value == null ? [] : [value]));
    return Object.assign({}, ...values.map((value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {})));
  }
  if (kind === "switch") {
    const value = renderTemplate(config.value, context);
    const cases = Array.isArray(config.cases) ? config.cases.map(String) : [];
    const matched = cases.find((item) => item === String(value ?? "")) ?? "default";
    return { value, matched };
  }
  if (kind === "stop") {
    const message = String(renderTemplate(config.message ?? "Stopped", context) ?? "Stopped");
    throw new Error(message);
  }
  if (kind === "loop") return itemsFrom(renderTemplate(config.items, context));
  throw new Error(`Unknown step kind ${kind}.`);
}

export function runJavaScript(source: string, input: unknown, item: unknown): Promise<unknown> {
  return runSandboxedJavaScript(source, input, item);
}

type Env = Record<string, string | undefined>;

export function pythonSandbox(env: Env): { uid: number; gid: number } | null {
  const uid = Number(env.PYTHON_SANDBOX_UID);
  if (!env.PYTHON_SANDBOX_UID || !Number.isInteger(uid) || uid < 0) return null;
  const gid = env.PYTHON_SANDBOX_GID ? Number(env.PYTHON_SANDBOX_GID) : uid;
  if (!Number.isInteger(gid) || gid < 0) return null;
  return { uid, gid };
}

// Hard limits are set before the step's code runs, and an unprivileged user can't raise them again.
export function pythonProgram(source: string): string {
  return [
    "import json,sys,resource",
    "resource.setrlimit(resource.RLIMIT_AS, (256 * 1024 * 1024, 256 * 1024 * 1024))",
    "resource.setrlimit(resource.RLIMIT_CPU, (5, 5))",
    "resource.setrlimit(resource.RLIMIT_NPROC, (0, 0))",
    "resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))",
    "data=json.load(sys.stdin)",
    'input=data.get("input")',
    'item=data.get("item")',
    "result=None",
    source,
    "print(json.dumps(result))",
  ].join("\n");
}

// Python runs as a separate unprivileged user so it can't read the worker's
// environment through /proc or its files. Without that user it does not run.
export function runPython(source: string, input: unknown, item: unknown, env: Env = process.env): Promise<unknown> {
  if (source.length > MAX_CODE) return Promise.reject(new Error("Code is longer than 16KB."));
  const sandbox = pythonSandbox(env);
  if (!sandbox) return Promise.reject(new Error("Python steps are off. Set PYTHON_SANDBOX_UID on the worker to run them as an unprivileged user."));
  const program = pythonProgram(source);
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-I", "-c", program], { env: { PATH: "/usr/local/bin:/usr/bin:/bin" } as unknown as NodeJS.ProcessEnv, timeout: 5000, uid: sandbox.uid, gid: sandbox.gid, cwd: "/tmp" });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error: NodeJS.ErrnoException) =>
      reject(new Error(error.code === "EPERM" ? "The worker can't switch to PYTHON_SANDBOX_UID. Run the worker as root or unset it." : "Python is not installed on the worker.")),
    );
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(stderr.trim().slice(0, 500) || "Python failed."));
      else {
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(new Error("Python did not print JSON. Assign result."));
        }
      }
    });
    child.stdin.end(JSON.stringify({ input, item }));
  });
}

export function assertRemoteHost(host: string, address: string, allowPrivateNetwork: boolean) {
  if (isMetadataAddress(address) || isLinkLocalAddress(address)) throw new Error("Link-local and metadata addresses are blocked.");
  if (!allowPrivateNetwork && isPrivateAddress(address)) throw new Error(`${host} is on a private network, and this step does not allow that.`);
}
