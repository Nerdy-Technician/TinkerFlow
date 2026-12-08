import SwaggerParser from "@apidevtools/swagger-parser";
import { convertObj } from "swagger2openapi";
import YAML from "yaml";
import { reindentQuotedContinuations } from "./repair";
import { dereferenceLocal } from "./resolve";
import { operationIsNoisy } from "./visibility";

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

export type ParsedOperation = {
  operationId: string;
  method: string;
  path: string;
  summary: string;
  parameters: unknown[];
  requestBodySchema: unknown | null;
  hidden?: boolean;
};

export type ParsedSpec = {
  name: string;
  description: string;
  baseUrl: string;
  basePath: string;
  version: string;
  warnings: string[];
  document: unknown;
  operations: ParsedOperation[];
};

type OpenApiDocument = {
  openapi?: string;
  swagger?: string;
  info?: { title?: string; description?: string; version?: string };
  servers?: { url?: string }[];
  security?: unknown;
  paths?: Record<string, Record<string, OperationObject> | undefined>;
};

type OperationObject = {
  operationId?: string;
  summary?: string;
  tags?: string[];
  security?: unknown;
  parameters?: unknown[];
  requestBody?: {
    content?: Record<string, { schema?: unknown } | undefined>;
  };
};

function readDocument(source: string, warnings: string[]): OpenApiDocument {
  try {
    return YAML.parse(source, { maxAliasCount: -1 }) as OpenApiDocument;
  } catch {
    try {
      const repaired = YAML.parse(reindentQuotedContinuations(source), { maxAliasCount: -1 }) as OpenApiDocument;
      warnings.push("The YAML had badly indented multi-line strings. TinkerFlow re-indented them to read it.");
      return repaired;
    } catch {
      throw new Error("Spec is not valid JSON or YAML");
    }
  }
}

export async function parseSpec(source: string): Promise<ParsedSpec> {
  const warnings: string[] = [];
  const document = readDocument(source, warnings);
  if (!document || typeof document !== "object") {
    throw new Error("Document is not an OpenAPI or Swagger spec");
  }

  const openapi = document.swagger ? await convertSwagger(document) : document;
  if (typeof openapi.openapi !== "string") {
    throw new Error("Document is not an OpenAPI or Swagger spec");
  }

  let validated: OpenApiDocument;
  try {
    validated = (await SwaggerParser.validate(structuredClone(openapi) as never, { resolve: { external: false, file: false, http: false }, dereference: { circular: "ignore" } } as never)) as unknown as OpenApiDocument;
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : "validation failed";
    warnings.push(`The spec does not fully validate (${reason}). Imported it anyway; check the actions you use.`);
    validated = dereferenceLocal(openapi) as OpenApiDocument;
  }
  const serverUrl = validated.servers?.[0]?.url?.trim() ?? "";
  return {
    name: validated.info?.title?.trim() || "Untitled API",
    description: validated.info?.description?.trim() || "",
    baseUrl: /^https?:\/\/[^{}]+$/i.test(serverUrl) ? serverUrl.replace(/\/$/, "") : "",
    basePath: serverPathPrefix(serverUrl),
    version: validated.info?.version?.trim() || "",
    warnings,
    document: openapi,
    operations: collectOperations(validated),
  };
}

export function serverPathPrefix(url: string): string {
  let rest = url.trim();
  rest = rest.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "");
  rest = rest.replace(/^\{[^}]*\}(:\/\/\{[^}]*\})?(:\{[^}]*\}|:\d+)?/, "");
  if (!rest.startsWith("/") || rest.includes("{")) return "";
  return rest.replace(/\/+$/, "");
}

export function joinBaseUrl(host: string, basePath: string): string {
  const origin = host.trim().replace(/\/+$/, "");
  if (!basePath || new URL(origin).pathname.replace(/\/+$/, "").endsWith(basePath)) return origin;
  return `${origin}${basePath}`;
}

function convertSwagger(document: OpenApiDocument): Promise<OpenApiDocument> {
  return new Promise((resolve, reject) => {
    convertObj(document, { patch: true, warnOnly: true, resolve: false, resolveInternal: false } as never, (error, options) => {
      if (error || !options?.openapi) {
        reject(error ?? new Error("Swagger conversion failed"));
        return;
      }
      resolve(options.openapi as OpenApiDocument);
    });
  });
}

function collectOperations(document: OpenApiDocument): ParsedOperation[] {
  const operations: ParsedOperation[] = [];
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    if (!item) continue;
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) continue;
      operations.push({
        operationId: operation.operationId || fallbackOperationId(method, path),
        method: method.toUpperCase(),
        path,
        summary: operation.summary?.trim() || "",
        parameters: (operation.parameters ?? []).filter((parameter) => {
          return !parameter || typeof parameter !== "object" || (parameter as { in?: string }).in !== "body";
        }),
        requestBodySchema: jsonSchema(operation),
        hidden: operationIsNoisy({
          path,
          tags: Array.isArray(operation.tags) ? operation.tags.filter((tag) => typeof tag === "string") : [],
          security: operation.security,
          globalSecurity: document.security,
        }),
      });
    }
  }
  return operations;
}

function jsonSchema(operation: OperationObject): unknown | null {
  const content = operation.requestBody?.content;
  if (!content) return null;
  return content["application/json"]?.schema ?? Object.values(content)[0]?.schema ?? null;
}

function fallbackOperationId(method: string, path: string): string {
  const slug = path
    .replace(/[{}]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return `${method}_${slug || "root"}`;
}
