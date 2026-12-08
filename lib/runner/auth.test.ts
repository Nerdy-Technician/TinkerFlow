import { describe, expect, it } from "vitest";
import { executeRun, type IntegrationAuth } from "./execute";

async function sentHeaders(auth: IntegrationAuth) {
  let seen = new Headers();
  await executeRun({
    trigger: { body: {} },
    resolve: async () => "93.184.216.34",
    fetch: (async (_url: string, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response("{}", { status: 200 });
    }) as typeof fetch,
    steps: [{ key: "call", method: "POST", path: "/", inputTemplate: {}, integration: { id: "i", baseUrl: "https://ntfy.example.com", allowPrivateNetwork: false, auth } }],
  });
  return seen;
}

describe("empty credentials", () => {
  it("sends no Authorization header for a blank bearer token", async () => {
    expect((await sentHeaders({ type: "bearer", token: "" })).has("authorization")).toBe(false);
    expect((await sentHeaders({ type: "bearer", token: "tk" })).get("authorization")).toBe("Bearer tk");
  });

  it("sends no API key header for a blank key", async () => {
    expect((await sentHeaders({ type: "apiKey", header: "X-Api-Key", secret: "" })).has("x-api-key")).toBe(false);
  });
});
