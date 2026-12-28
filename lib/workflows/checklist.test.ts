import { describe, expect, it } from "vitest";
import { productionChecklist, type ChecklistInput } from "./checklist";

const ready: ChecklistInput = {
  stepCount: 2,
  errorWorkflowId: "wf-errors",
  errorListeners: 0,
  minutesSaved: 15,
  notifications: { email: true, channel: false },
  lastRunStatus: "succeeded",
  missingCredentials: [],
  trigger: "manual",
};

const done = (input: ChecklistInput) => Object.fromEntries(productionChecklist(input).map((item) => [item.id, item.done]));

describe("productionChecklist", () => {
  it("passes a workflow that is ready", () => {
    expect(productionChecklist(ready).every((item) => item.done)).toBe(true);
  });

  it("accepts an instance-wide error listener instead of a chosen one", () => {
    expect(done({ ...ready, errorWorkflowId: "", errorListeners: 1 }).error).toBe(true);
    expect(done({ ...ready, errorWorkflowId: "", errorListeners: 0 }).error).toBe(false);
  });

  it("flags what is missing", () => {
    const result = done({ ...ready, stepCount: 0, minutesSaved: 0, notifications: { email: false, channel: false }, lastRunStatus: "failed", missingCredentials: ["fetchTicket"] });
    expect(result).toMatchObject({ steps: false, time: false, notify: false, tested: false, credentials: false });
  });

  it("names the steps without a credential", () => {
    const item = productionChecklist({ ...ready, missingCredentials: ["a", "b"] }).find((entry) => entry.id === "credentials");
    expect(item?.detail).toContain("a, b");
  });
});
