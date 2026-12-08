import { describe, expect, it } from "vitest";
import { openApi3, swagger2 } from "./fixtures";
import { parseSpec } from "./parse";

describe("parseSpec", () => {
  it("reads OpenAPI 3 operations, title, and server url", async () => {
    const spec = await parseSpec(openApi3);
    expect(spec.name).toBe("Ticket Desk");
    expect(spec.description).toBe("Create and fetch tickets.");
    expect(spec.baseUrl).toBe("https://desk.example.com/api");
    expect(spec.operations.map((operation) => operation.operationId).sort()).toEqual([
      "createTicket",
      "getTicket",
    ]);
    const getTicket = spec.operations.find((operation) => operation.operationId === "getTicket");
    expect(getTicket).toMatchObject({ method: "GET", path: "/tickets/{id}", summary: "Fetch a ticket" });
    expect(getTicket?.parameters).toEqual([
      expect.objectContaining({ name: "id", in: "path", required: true }),
    ]);
    const create = spec.operations.find((operation) => operation.operationId === "createTicket");
    expect(create?.requestBodySchema).toMatchObject({
      type: "object",
      properties: { subject: { type: "string" } },
    });
  });

  it("converts Swagger 2 into operations with an https base url", async () => {
    const spec = await parseSpec(swagger2);
    expect(spec.name).toBe("Legacy Lamp");
    expect(spec.baseUrl).toBe("https://lamps.internal/v1");
    expect(spec.operations).toEqual([
      expect.objectContaining({
        operationId: "setLamp",
        method: "PATCH",
        path: "/lamps/{id}",
        summary: "Set lamp power",
      }),
    ]);
    expect(spec.operations[0]?.requestBodySchema).toMatchObject({
      type: "object",
      properties: { on: { type: "boolean" } },
    });
  });

  it("rejects a document that is not an API spec", async () => {
    await expect(parseSpec("{ \"hello\": true }")).rejects.toThrow(/openapi|swagger/i);
  });
});

describe("parseSpec safety and tolerance", () => {
  it("never follows external $refs to local files or URLs", async () => {
    const spec = JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Sneaky", version: "1" },
      paths: {
        "/a": { get: { operationId: "a", parameters: [{ $ref: "/etc/passwd#/x" }], responses: { "200": { $ref: "http://169.254.169.254/latest#/x" } } } },
      },
    });
    const parsed = await parseSpec(spec);
    expect(JSON.stringify(parsed.operations)).not.toContain("root:");
    expect(parsed.operations[0]?.operationId).toBe("a");
  });

  it("imports specs that fail strict validation and reports a warning", async () => {
    const spec = JSON.stringify({
      openapi: "3.2.0",
      info: { title: "Newer", version: "1" },
      servers: [{ url: "{server}/api/v1" }],
      paths: { "/things": { get: { operationId: "listThings", responses: { "403": { $ref: "#/components/responses/403" } } } } },
    });
    const parsed = await parseSpec(spec);
    expect(parsed.operations.map((operation) => operation.operationId)).toEqual(["listThings"]);
    expect(parsed.warnings[0]).toMatch(/does not fully validate/);
    expect(parsed.basePath).toBe("/api/v1");
    expect(parsed.baseUrl).toBe("");
  });

  it("repairs under-indented multi-line quoted YAML strings", async () => {
    const spec = ["openapi: 3.0.0", "info:", "  title: Wrapped", "  version: '1'", "x-notes:", "  a:", '    description: "first line', '    second line"', "paths: {}"].join("\n");
    const parsed = await parseSpec(spec);
    expect(parsed.name).toBe("Wrapped");
    expect(parsed.warnings[0]).toMatch(/re-indented/);
  });
});

describe("serverPathPrefix", () => {
  it("keeps only the path after templated or absolute hosts", async () => {
    const { serverPathPrefix, joinBaseUrl } = await import("./parse");
    expect(serverPathPrefix("{protocol}://{hostpath}")).toBe("");
    expect(serverPathPrefix("{server}/api/v1")).toBe("/api/v1");
    expect(serverPathPrefix("http://localhost/api/v2.0/")).toBe("/api/v2.0");
    expect(serverPathPrefix("/api")).toBe("/api");
    expect(serverPathPrefix("{protocol}://{host}:{port}")).toBe("");
    expect(joinBaseUrl("https://git.lan/", "/api/v1")).toBe("https://git.lan/api/v1");
    expect(joinBaseUrl("https://git.lan/api/v1", "/api/v1")).toBe("https://git.lan/api/v1");
  });
});
