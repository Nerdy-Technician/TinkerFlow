import { describe, expect, it } from "vitest";
import { packWorkflows, readPortableFile, resolveSteps } from "./portable";

const workflow = {
  name: "Tickets",
  triggerType: "webhook" as const,
  cron: "",
  steps: [{ stepKey: "create", app: "Desk", operationId: "createTicket", input: { body: { title: "Hi" } }, x: 280, y: 0 }],
  edges: [{ from: "trigger", to: "create", on: "always" as const }],
};

describe("workflow files", () => {
  it("reads a bundle and a single workflow", () => {
    const [read] = readPortableFile(packWorkflows([workflow]));
    expect(read?.name).toBe("Tickets");
    expect(read?.steps[0]?.operationId).toBe("createTicket");
    expect(read?.edges[0]?.to).toBe("create");
    expect(readPortableFile(JSON.stringify({ tinkerflow: 1, workflow }))[0]?.name).toBe("Tickets");
  });

  it("rejects a file that is not ours", () => {
    expect(() => readPortableFile("{}")).toThrow(/TinkerFlow/);
  });

  it("matches actions by app name and operation id", () => {
    expect(resolveSteps(workflow.steps, [{ id: "op-1", app: "desk", operationId: "createTicket" }])[0]?.operationId).toBe("op-1");
    expect(() => resolveSteps(workflow.steps, [])).toThrow(/Desk/);
  });
});
