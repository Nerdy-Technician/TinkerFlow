import { describe, expect, it } from "vitest";
import { executeRun, type RunIntegration, type RunStep } from "./execute";

const integration: RunIntegration = {
  id: "int-1",
  baseUrl: "https://desk.example.com/api",
  allowPrivateNetwork: false,
  auth: { type: "apiKey", header: "X-API-Key", secret: "desk-key" },
};

const steps: RunStep[] = [
  {
    key: "fetch",
    method: "GET",
    path: "/tickets/{id}",
    inputTemplate: { path: { id: "{{trigger.body.id}}" } },
    integration,
  },
  {
    key: "comment",
    method: "POST",
    path: "/tickets/{id}/comments",
    inputTemplate: {
      path: { id: "{{steps.fetch.json.id}}" },
      body: { text: "status {{steps.fetch.json.status}}" },
    },
    integration,
  },
];

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("executeRun", () => {
  it("calls steps in order and keeps json for the next step", async () => {
    const calls: string[] = [];
    const result = await executeRun({
      trigger: { body: { id: "t-1" } },
      steps,
      resolve: async () => "93.184.216.34",
      fetch: async (url, init) => {
        calls.push(`${init?.method} ${url}`);
        expect(new Headers(init?.headers).get("X-API-Key")).toBe("desk-key");
        if (String(url).endsWith("/tickets/t-1")) return jsonResponse(200, { id: "t-1", status: "open" });
        expect(init?.body).toBe(JSON.stringify({ text: "status open" }));
        return jsonResponse(201, { ok: true });
      },
    });

    expect(calls).toEqual([
      "GET https://desk.example.com/api/tickets/t-1",
      "POST https://desk.example.com/api/tickets/t-1/comments",
    ]);
    expect(result.status).toBe("succeeded");
    expect(result.steps[0]?.responseStatus).toBe(200);
    expect(result.steps[1]?.responseStatus).toBe(201);
  });

  it("stops on the first failed response and keeps earlier steps", async () => {
    const result = await executeRun({
      trigger: { body: { id: "t-1" } },
      steps,
      resolve: async () => "93.184.216.34",
      fetch: async (url) => {
        if (String(url).endsWith("/tickets/t-1")) return jsonResponse(200, { id: "t-1", status: "open" });
        return jsonResponse(500, { error: "nope" });
      },
    });
    expect(result.status).toBe("failed");
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0]?.status).toBe("succeeded");
    expect(result.steps[1]?.status).toBe("failed");
    expect(result.steps[1]?.responseStatus).toBe(500);
  });

  it("redacts secrets from the stored request", async () => {
    const result = await executeRun({
      trigger: { body: { id: "t-1" } },
      steps: [steps[0]!],
      resolve: async () => "93.184.216.34",
      fetch: async () => jsonResponse(200, { id: "t-1" }),
    });
    expect(JSON.stringify(result.steps[0]?.request)).not.toContain("desk-key");
    expect(result.steps[0]?.request.headers["X-API-Key"]).toBe("***");
  });

  it("fetches an oauth client-credentials token once per run", async () => {
    const oauth: RunIntegration = {
      id: "int-2",
      baseUrl: "https://desk.example.com/api",
      allowPrivateNetwork: false,
      auth: {
        type: "oauth2_client_credentials",
        tokenUrl: "https://desk.example.com/oauth/token",
        clientId: "cid",
        clientSecret: "csecret",
        scope: "tickets.write",
      },
    };
    let tokenCalls = 0;
    const result = await executeRun({
      trigger: { body: {} },
      steps: [
        { key: "a", method: "GET", path: "/a", inputTemplate: {}, integration: oauth },
        { key: "b", method: "GET", path: "/b", inputTemplate: {}, integration: oauth },
      ],
      resolve: async () => "93.184.216.34",
      fetch: async (url, init) => {
        if (String(url) === "https://desk.example.com/oauth/token") {
          tokenCalls += 1;
          const body = String(init?.body);
          expect(body).toContain("client_id=cid");
          expect(body).toContain("client_secret=csecret");
          expect(body).toContain("grant_type=client_credentials");
          return jsonResponse(200, { access_token: "access-1", token_type: "Bearer" });
        }
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer access-1");
        return jsonResponse(200, { ok: true });
      },
    });
    expect(tokenCalls).toBe(1);
    expect(result.status).toBe("succeeded");
    expect(JSON.stringify(result)).not.toContain("csecret");
    expect(JSON.stringify(result)).not.toContain("access-1");
  });
});
