import { describe, expect, it } from "vitest";
import { executeRun, type RunStep } from "./execute";
import { redactValue } from "./redact";

describe("redactValue", () => {
  it("redacts nested strings", () => {
    expect(redactValue({ a: { b: ["x sekret y"] } }, ["sekret"])).toEqual({ a: { b: ["x *** y"] } });
  });

  it("ignores secrets shorter than 3 characters", () => {
    expect(redactValue("ab", ["ab"])).toBe("ab");
  });

  it("leaves object keys alone", () => {
    expect(redactValue({ sekret: 1 }, ["sekret"])).toEqual({ sekret: 1 });
  });
});

describe("stored step output", () => {
  const step = (key: string, kind: string, config: Record<string, unknown>): RunStep => ({
    key,
    kind,
    method: "",
    path: "",
    inputTemplate: {},
    config,
    integration: null,
  });

  it("redacts what is stored but hands later steps the real value", async () => {
    const result = await executeRun({
      trigger: { body: { token: "tok-123" } },
      secretValues: ["tok-123"],
      fetch,
      steps: [step("code", "code", { source: "return input.trigger.token" }), step("length", "code", { source: "return input.steps.code.json.length" })],
    });
    expect(result.status).toBe("succeeded");
    expect(result.steps[0]?.json).toBe("***");
    expect(result.steps[1]?.json).toBe(7);
  });

  it("redacts errors", async () => {
    const result = await executeRun({
      trigger: { body: {} },
      secretValues: ["tok-123"],
      fetch,
      steps: [step("boom", "code", { source: 'throw new Error("bad tok-123")' })],
    });
    expect(result.error).toBe("bad ***");
    expect(result.steps[0]?.error).toBe("bad ***");
  });
});

describe("credential secrets in stored output", () => {
  it("redacts an integration's token echoed back by the API", async () => {
    const echo = (async (_url: string, init?: RequestInit) =>
      new Response(JSON.stringify({ saw: new Headers(init?.headers).get("authorization") }), { status: 200 })) as typeof fetch;
    const result = await executeRun({
      trigger: { body: {} },
      fetch: echo,
      resolve: async () => "93.184.216.34",
      steps: [
        {
          key: "call",
          method: "GET",
          path: "/me",
          inputTemplate: {},
          integration: { id: "i", baseUrl: "https://api.example.com", allowPrivateNetwork: false, auth: { type: "bearer", token: "tok-bearer-123" } },
        },
      ],
    });
    expect(result.steps[0]?.status).toBe("succeeded");
    expect(result.steps[0]?.json).toEqual({ saw: "Bearer ***" });
  });

  it("redacts a step's own secret, like an SSH key or AI key", async () => {
    const result = await executeRun({
      trigger: { body: {} },
      fetch,
      steps: [{ key: "code", kind: "code", method: "", path: "", inputTemplate: {}, config: { source: 'return "key-abcdef"' }, secret: { apiKey: "key-abcdef" }, integration: null }],
    });
    expect(result.steps[0]?.json).toBe("***");
  });
});
