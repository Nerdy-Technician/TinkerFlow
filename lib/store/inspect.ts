import YAML from "yaml";
import { reindentQuotedContinuations } from "../openapi/repair";
import { extractProxmoxSchema } from "../openapi/proxmox";

export type SpecSummary = { title: string; version: string; openapi: string; paths: number; operations: number };

const methods = ["get", "post", "put", "patch", "delete", "head", "options"];

export function looksLikeHtml(text: string, contentType = ""): boolean {
  return contentType.includes("text/html") || /^\s*<(!doctype|html|head|body)/i.test(text);
}

export function extractSwaggerUiInit(script: string): string | null {
  const match = script.match(/"swaggerDoc"\s*:\s*(\{[\s\S]*\})\s*,\s*"customOptions"/);
  if (!match?.[1]) return null;
  try {
    return JSON.stringify(JSON.parse(match[1]));
  } catch {
    return null;
  }
}

export function readSpecObject(text: string): Record<string, unknown> | null {
  for (const candidate of [text, null]) {
    try {
      const value = YAML.parse(candidate ?? reindentQuotedContinuations(text), { maxAliasCount: -1 }) as unknown;
      if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
      return null;
    } catch {
      continue;
    }
  }
  return null;
}

export function summarizeSpec(text: string, format: "openapi" | "proxmox-apidoc" = "openapi"): SpecSummary | null {
  if (format === "proxmox-apidoc") {
    try {
      let paths = 0;
      let operations = 0;
      const visit = (node: { path?: string; info?: Record<string, unknown>; children?: unknown[] }) => {
        if (node.path && node.info) {
          paths += 1;
          operations += Object.keys(node.info).length;
        }
        for (const child of node.children ?? []) visit(child as typeof node);
      };
      for (const node of extractProxmoxSchema(text)) visit(node);
      return { title: "Proxmox VE API", version: "pve", openapi: "apidoc.js", paths, operations };
    } catch {
      return null;
    }
  }
  const document = readSpecObject(text);
  if (!document) return null;
  const openapi = typeof document.openapi === "string" ? document.openapi : typeof document.swagger === "string" ? `swagger ${document.swagger}` : null;
  if (!openapi) return null;
  const info = (document.info ?? {}) as { title?: unknown; version?: unknown };
  const paths = (document.paths ?? {}) as Record<string, Record<string, unknown> | null>;
  let operations = 0;
  for (const item of Object.values(paths)) {
    if (!item || typeof item !== "object") continue;
    operations += methods.filter((method) => method in item).length;
  }
  return {
    title: typeof info.title === "string" ? info.title : "Untitled API",
    version: info.version == null ? "" : String(info.version),
    openapi,
    paths: Object.keys(paths).length,
    operations,
  };
}
