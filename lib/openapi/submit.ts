import { joinBaseUrl, parseSpec, type ParsedSpec } from "./parse";
import { findCatalogApp } from "../store/catalog";
import { loadRemoteSpec } from "../store/load";

export async function specFromForm(formData: FormData): Promise<{ parsed: ParsedSpec; sourceUrl: string | null; baseUrl?: string }> {
  const file = formData.get("spec");
  const specUrl = String(formData.get("specUrl") ?? "").trim();
  if (!specUrl && (!(file instanceof File) || file.size === 0)) {
    throw new Error("Choose a JSON or YAML file, or paste a spec URL.");
  }
  // Apps installed from a pack keep "pack:<slug>" as their source, so refreshing re-reads the pack's spec.
  if (specUrl.startsWith("pack:")) {
    const slug = specUrl.slice("pack:".length);
    const app = findCatalogApp(slug);
    if (!app || app.spec.kind !== "inline") throw new Error(`There is no pack called ${slug}.`);
    return { parsed: await parseSpec(JSON.stringify(app.spec.document)), sourceUrl: specUrl };
  }
  if (specUrl) {
    const url = new URL(specUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("The spec URL has to start with http:// or https://.");
    const parsed = await loadRemoteSpec(specUrl, { allowPrivateNetwork: formData.get("allowPrivateNetwork") === "on" });
    return { parsed, sourceUrl: specUrl, baseUrl: parsed.baseUrl || joinBaseUrl(url.origin, parsed.basePath) };
  }
  return { parsed: await parseSpec(await (file as File).text()), sourceUrl: null };
}
