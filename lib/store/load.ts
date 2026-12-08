import { bundleExternalRefs, hasExternalRefs } from "../openapi/bundle";
import { parseSpec, type ParsedSpec } from "../openapi/parse";
import { proxmoxToOpenApi } from "../openapi/proxmox";
import { guardedFetchText } from "./fetch";
import { extractSwaggerUiInit, readSpecObject } from "./inspect";

export async function loadRemoteSpec(
  specUrl: string,
  options: { format?: "openapi" | "proxmox-apidoc"; allowPrivateNetwork: boolean; headers?: Record<string, string>; fetchImpl?: typeof fetch; resolve?: (hostname: string) => Promise<string> },
): Promise<ParsedSpec> {
  const get = async (url: string) => {
    const fetched = await guardedFetchText(url, { allowPrivateNetwork: options.allowPrivateNetwork, headers: options.headers, fetchImpl: options.fetchImpl, resolve: options.resolve });
    if (fetched.status >= 400) throw new Error(`${url} answered HTTP ${fetched.status}.`);
    return fetched;
  };
  const fetched = await get(specUrl);
  if (options.format === "proxmox-apidoc") return parseSpec(JSON.stringify(proxmoxToOpenApi(fetched.text)));
  const source = fetched.url.endsWith("swagger-ui-init.js") ? extractSwaggerUiInit(fetched.text) : fetched.text;
  if (!source) throw new Error("Could not find the spec inside that Swagger UI page.");
  const document = readSpecObject(source);
  if (document && hasExternalRefs(document)) {
    const bundled = await bundleExternalRefs(document, fetched.url, async (url) => (await get(url)).text);
    const parsed = await parseSpec(JSON.stringify(bundled));
    return { ...parsed, warnings: ["The spec was split across several files. TinkerFlow joined them.", ...parsed.warnings] };
  }
  return parseSpec(source);
}
