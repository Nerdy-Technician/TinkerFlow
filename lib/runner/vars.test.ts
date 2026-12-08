import { describe, expect, it } from "vitest";
import { executeRun, type RunStep } from "./execute";

const step: RunStep = {
  key: "lookup",
  method: "POST",
  path: "/companies/{id}",
  inputTemplate: { path: { id: "{{vars.company}}" }, query: { key: "{{vars.apiToken}}" }, body: { token: "{{vars.apiToken}}" } },
  integration: { id: "int-1", baseUrl: "https://psa.example.com", allowPrivateNetwork: false, auth: { type: "none" } },
};

describe("variables in runs", () => {
  it("renders vars and masks secret values in stored requests and responses", async () => {
    const seen: string[] = [];
    const fetchImpl: typeof fetch = async (url, init) => {
      seen.push(`${String(url)} ${String(init?.body)}`);
      return new Response(JSON.stringify({ echoed: "s3cret-token" }), { status: 200 });
    };
    const result = await executeRun({
      trigger: { body: {} },
      steps: [step],
      fetch: fetchImpl,
      resolve: async () => "93.184.216.34",
      vars: { company: "42", apiToken: "s3cret-token" },
      secretValues: ["s3cret-token"],
    });
    expect(seen[0]).toContain("/companies/42");
    expect(seen[0]).toContain("s3cret-token");
    const stored = JSON.stringify(result.steps[0]?.request);
    expect(stored).not.toContain("s3cret-token");
    expect(stored).toContain("/companies/42");
    expect(result.steps[0]?.responseBody).not.toContain("s3cret-token");
    expect(result.steps[0]?.json).toEqual({ echoed: "s3cret-token" });
  });
});
