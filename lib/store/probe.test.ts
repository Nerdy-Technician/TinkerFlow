import { describe, expect, it } from "vitest";
import { bundleExternalRefs } from "../openapi/bundle";
import { catalog, findCatalogApp, publishedSpecUrl } from "./catalog";
import { guardedFetchText } from "./fetch";
import { normalizeHost, probeCatalogApp, probeCustom } from "./probe";

const spec = JSON.stringify({ openapi: "3.0.3", info: { title: "Lamp API", version: "2.1" }, paths: { "/lamps": { get: {}, post: {} } } });

type Route = { status?: number; body?: string; headers?: Record<string, string> };

function fakeServer(routes: Record<string, Route>) {
  const seen: { url: string; headers: Record<string, string> }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    seen.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    const route = routes[url];
    if (!route) return new Response("nope", { status: 404 });
    return new Response(route.body ?? "", { status: route.status ?? 200, headers: route.headers });
  };
  return { seen, fetchImpl };
}

const lan = async () => "192.168.1.20";

describe("normalizeHost", () => {
  it("adds a scheme, strips slashes, and refuses credentials in the URL", () => {
    expect(normalizeHost("paperless.lan:8000/")).toBe("http://paperless.lan:8000");
    expect(() => normalizeHost("https://user:pw@host")).toThrow(/credential/);
  });
});

describe("probeCatalogApp for apps that serve their own spec", () => {
  it("walks the candidate paths and stops at the first real spec", async () => {
    const app = findCatalogApp("authentik")!;
    const { fetchImpl } = fakeServer({ "http://auth.lan/api/v3/schema/": { body: spec, headers: { "content-type": "application/json" } } });
    const result = await probeCatalogApp(app, { host: "auth.lan", allowPrivateNetwork: true, fetchImpl, resolve: lan });
    expect(result.ok).toBe(true);
    expect(result.attempts.map((attempt) => attempt.outcome)).toEqual(["missing", "found"]);
    expect(result.summary).toMatchObject({ title: "Lamp API", operations: 2 });
  });

  it("reports when the spec needs a signed-in request", async () => {
    const app = findCatalogApp("vault")!;
    const { fetchImpl } = fakeServer({ "http://vault.lan:8200/v1/sys/internal/specs/openapi": { status: 403, body: "{}" } });
    const result = await probeCatalogApp(app, { host: "vault.lan:8200", allowPrivateNetwork: true, fetchImpl, resolve: lan });
    expect(result.ok).toBe(false);
    expect(result.attempts[0]?.outcome).toBe("auth");
  });

  it("refuses private addresses unless the box is ticked", async () => {
    const app = findCatalogApp("mealie")!;
    const { fetchImpl, seen } = fakeServer({ "http://mealie.lan/openapi.json": { body: spec } });
    const result = await probeCatalogApp(app, { host: "mealie.lan", allowPrivateNetwork: false, fetchImpl, resolve: lan });
    expect(result.ok).toBe(false);
    expect(result.attempts[0]?.detail).toMatch(/Private network/);
    expect(seen).toHaveLength(0);
  });

  it("pulls the spec out of a swagger-ui-express page", async () => {
    const app = findCatalogApp("patchmon")!;
    const init = `window.onload = function() { var options = {"swaggerDoc": ${spec}, "customOptions": {}}; }`;
    const { fetchImpl } = fakeServer({
      "http://patch.lan/api/v1/api-docs": { body: "<!DOCTYPE html><html></html>", headers: { "content-type": "text/html" } },
      "http://patch.lan/api/v1/api-docs/swagger-ui-init.js": { body: init, headers: { "content-type": "application/javascript" } },
    });
    const result = await probeCatalogApp(app, { host: "patch.lan", allowPrivateNetwork: true, fetchImpl, resolve: lan });
    expect(result.ok).toBe(true);
    expect(result.specUrl).toBe("http://patch.lan/api/v1/api-docs/swagger-ui-init.js");
  });
});

describe("probeCatalogApp for published specs", () => {
  it("checks the public spec and whether your server answers", async () => {
    const app = findCatalogApp("sonarr")!;
    const url = publishedSpecUrl(app.spec as Extract<typeof app.spec, { kind: "published" }>);
    const { fetchImpl } = fakeServer({ [url]: { body: spec }, "http://sonarr.lan:8989/": { status: 401 } });
    const resolve = async (host: string) => (host === "sonarr.lan" ? "192.168.1.30" : "185.199.108.133");
    const result = await probeCatalogApp(app, { host: "sonarr.lan:8989", allowPrivateNetwork: true, fetchImpl, resolve });
    expect(result.ok).toBe(true);
    expect(result.host).toEqual({ reachable: true, detail: "Responded with HTTP 401." });
  });

  it("fills the version into versioned spec URLs and rejects odd versions", () => {
    const n8n = findCatalogApp("n8n")!.spec;
    if (n8n.kind !== "published") throw new Error("n8n should use a published spec");
    expect(publishedSpecUrl(n8n, "2.26.8")).toContain("n8n@2.26.8/");
    expect(publishedSpecUrl(n8n)).toContain("n8n@latest/");
    expect(() => publishedSpecUrl(n8n, "../../etc")).toThrow();
  });
});

describe("probeCustom", () => {
  it("scans common paths when no path is given", async () => {
    const { fetchImpl } = fakeServer({ "http://thing.lan/v3/api-docs": { body: spec } });
    const result = await probeCustom({ host: "thing.lan", allowPrivateNetwork: true, fetchImpl, resolve: lan });
    expect(result.ok).toBe(true);
    expect(result.attempts.at(-1)?.url).toBe("http://thing.lan/v3/api-docs");
  });
});

describe("guardedFetchText", () => {
  it("drops auth headers on cross-origin redirects and blocks metadata hops", async () => {
    const { fetchImpl, seen } = fakeServer({
      "http://a.lan/spec": { status: 302, headers: { location: "http://b.lan/spec" } },
      "http://b.lan/spec": { body: spec },
      "http://c.lan/spec": { status: 302, headers: { location: "http://169.254.169.254/latest" } },
    });
    await guardedFetchText("http://a.lan/spec", { allowPrivateNetwork: true, headers: { authorization: "Token s3cret" }, fetchImpl, resolve: lan });
    expect(seen[0]?.headers.authorization).toBe("Token s3cret");
    expect(seen[1]?.headers.authorization).toBeUndefined();
    await expect(guardedFetchText("http://c.lan/spec", { allowPrivateNetwork: true, fetchImpl, resolve: async (host) => (host === "169.254.169.254" ? host : "192.168.1.9") })).rejects.toThrow(/metadata/);
  });
});

describe("bundleExternalRefs", () => {
  it("inlines same-origin files and keeps root refs local", async () => {
    const root = { openapi: "3.0.0", paths: { "/a": { $ref: "paths.yaml#/a" } }, components: { schemas: { Thing: { type: "object" } } } };
    const files: Record<string, string> = { "https://docs.example.com/v1/paths.yaml": "a:\n  get:\n    operationId: getA\n    responses:\n      '200':\n        $ref: 'openapi.yaml#/components/schemas/Thing'\n" };
    const bundled = (await bundleExternalRefs(root, "https://docs.example.com/v1/openapi.yaml", async (url) => files[url]!)) as typeof root & { paths: Record<string, unknown> };
    expect(bundled.paths["/a"]).toEqual({ get: { operationId: "getA", responses: { "200": { $ref: "#/components/schemas/Thing" } } } });
  });

  it("refuses refs to other sites", async () => {
    const root = { paths: { "/a": { $ref: "https://evil.example.net/x.yaml#/a" } } };
    await expect(bundleExternalRefs(root, "https://docs.example.com/openapi.yaml", async () => "")).rejects.toThrow(/another site/);
  });
});

describe("catalog", () => {
  it("has unique slugs, an icon, and a spec source for every app", () => {
    const slugs = new Set(catalog.map((app) => app.slug));
    expect(slugs.size).toBe(catalog.length);
    expect(catalog.length).toBe(70);
    for (const app of catalog) {
      expect(app.icon.slug).toMatch(/^[a-z0-9-]+$/);
      if (app.spec.kind === "hosted") expect(app.spec.paths.every((path) => path.startsWith("/"))).toBe(true);
      else if (app.spec.kind === "published") expect(app.spec.url).toMatch(/^https:\/\//);
    }
  });
});

describe("inline packs", () => {
  const pack = {
    ...catalog[0]!,
    slug: "lamp",
    spec: { kind: "inline" as const, document: JSON.parse(spec) as Record<string, unknown> },
  };

  it("needs no download and checks only the host", async () => {
    const { seen, fetchImpl } = fakeServer({ "http://lamp.lan/": { status: 200, body: "ok" } });
    const result = await probeCatalogApp(pack, { host: "lamp.lan", allowPrivateNetwork: true, fetchImpl, resolve: lan });
    expect(result.ok).toBe(true);
    expect(result.specUrl).toBe("pack:lamp");
    expect(result.summary?.title).toBe("Lamp API");
    expect(result.host?.reachable).toBe(true);
    expect(seen.map((item) => item.url)).toEqual(["http://lamp.lan/"]);
  });

  it("still installs when the host is down, with a warning", async () => {
    const fetchImpl: typeof fetch = async () => {
      throw Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    };
    const result = await probeCatalogApp(pack, { host: "lamp.lan", allowPrivateNetwork: true, fetchImpl, resolve: lan });
    expect(result.ok).toBe(true);
    expect(result.host?.reachable).toBe(false);
  });
});
