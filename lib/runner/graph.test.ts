import { describe, expect, it } from "vitest";
import { evaluateCondition } from "./condition";
import { executeRun, type RunEdge, type RunIntegration, type RunStep } from "./execute";

const integration: RunIntegration = {
  id: "int-1",
  baseUrl: "https://desk.example.com",
  allowPrivateNetwork: false,
  auth: { type: "none" },
};

const step = (key: string): RunStep => ({ key, method: "GET", path: `/${key}`, inputTemplate: {}, integration });

function server(statuses: Record<string, number>, bodies: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (url) => {
    const key = new URL(String(url)).pathname.slice(1);
    calls.push(key);
    return new Response(JSON.stringify(bodies[key] ?? {}), { status: statuses[key] ?? 200 });
  };
  return { calls, fetch: fetchImpl };
}

const base = { resolve: async () => "93.184.216.34", trigger: { body: { priority: "high" } } };

describe("executeRun with edges", () => {
  it("follows a condition on the trigger and skips the other branch", async () => {
    const edges: RunEdge[] = [
      { from: "trigger", to: "urgent", on: "always", condition: { left: "{{trigger.body.priority}}", op: "equals", right: "high" } },
      { from: "trigger", to: "normal", on: "always", condition: { left: "{{trigger.body.priority}}", op: "not_equals", right: "high" } },
    ];
    const { calls, fetch } = server({});
    const result = await executeRun({ ...base, steps: [step("urgent"), step("normal")], edges, fetch });
    expect(calls).toEqual(["urgent"]);
    expect(result.status).toBe("succeeded");
  });

  it("routes a failure to its failure branch and keeps the run successful", async () => {
    const edges: RunEdge[] = [
      { from: "trigger", to: "create", on: "always" },
      { from: "create", to: "notify", on: "success" },
      { from: "create", to: "alert", on: "failure" },
    ];
    const { calls, fetch } = server({ create: 500 });
    const result = await executeRun({ ...base, steps: [step("create"), step("notify"), step("alert")], edges, fetch });
    expect(calls).toEqual(["create", "alert"]);
    expect(result.status).toBe("succeeded");
    expect(result.steps.map((item) => item.status)).toEqual(["failed", "succeeded"]);
  });

  it("fails the run on an unhandled failure", async () => {
    const edges: RunEdge[] = [
      { from: "trigger", to: "create", on: "always" },
      { from: "create", to: "notify", on: "success" },
    ];
    const { calls, fetch } = server({ create: 404 });
    const result = await executeRun({ ...base, steps: [step("create"), step("notify")], edges, fetch });
    expect(calls).toEqual(["create"]);
    expect(result).toMatchObject({ status: "failed", error: "HTTP 404" });
  });

  it("runs a joined step once and never loops", async () => {
    const edges: RunEdge[] = [
      { from: "trigger", to: "a", on: "always" },
      { from: "trigger", to: "b", on: "always" },
      { from: "a", to: "join", on: "success" },
      { from: "b", to: "join", on: "success" },
      { from: "join", to: "a", on: "success" },
    ];
    const { calls, fetch } = server({});
    await executeRun({ ...base, steps: [step("a"), step("b"), step("join")], edges, fetch });
    expect(calls).toEqual(["a", "b", "join"]);
  });

  it("records step duration", async () => {
    let tick = 0;
    const { fetch } = server({});
    const result = await executeRun({ ...base, steps: [step("a")], fetch, now: () => (tick += 25) });
    expect(result.steps[0]?.durationMs).toBe(25);
  });
});

describe("authorization code tokens", () => {
  it("refreshes an expiring token once, reports it, and redacts it", async () => {
    const saved: unknown[] = [];
    const seen: string[] = [];
    const oauth: RunIntegration = {
      ...integration,
      auth: {
        type: "oauth2_authorization_code",
        tokenUrl: "https://login.example.com/token",
        clientId: "abc",
        clientSecret: "shh",
        accessToken: "old-token",
        refreshToken: "refresh-1",
        expiresAt: 1_000,
      },
    };
    const result = await executeRun({
      ...base,
      now: () => 10_000,
      steps: [{ ...step("a"), integration: oauth }, { ...step("b"), integration: oauth }],
      onTokens: async (_id, tokens) => {
        saved.push(tokens);
      },
      fetch: async (url, init) => {
        if (String(url).endsWith("/token")) {
          expect(String(init?.body)).toContain("grant_type=refresh_token");
          return new Response(JSON.stringify({ access_token: "new-token", expires_in: 3600 }), { status: 200 });
        }
        seen.push(new Headers(init?.headers).get("authorization") ?? "");
        return new Response("{}", { status: 200 });
      },
    });
    expect(seen).toEqual(["Bearer new-token", "Bearer new-token"]);
    expect(saved).toEqual([{ accessToken: "new-token", refreshToken: "refresh-1", expiresAt: 3_610_000 }]);
    expect(result.steps[0]?.request.headers.authorization).toBe("***");
  });
});

describe("evaluateCondition", () => {
  const context = { trigger: { body: { tags: ["vip"], count: 3 } }, steps: { get: { json: { state: "open" }, status: 200 } } };

  it("compares rendered values", () => {
    expect(evaluateCondition({ left: "{{steps.get.json.state}}", op: "equals", right: "open" }, context)).toBe(true);
    expect(evaluateCondition({ left: "{{steps.get.status}}", op: "lt", right: "300" }, context)).toBe(true);
    expect(evaluateCondition({ left: "{{trigger.body.tags}}", op: "contains", right: "vip" }, context)).toBe(true);
    expect(evaluateCondition({ left: "{{trigger.body.missing}}", op: "exists" }, context)).toBe(false);
    expect(evaluateCondition(null, context)).toBe(true);
  });
});
