import { describe, expect, it } from "vitest";
import { parseWorkerLabels, workflowVisible } from "./pools";

describe("worker labels", () => {
  it("treats a blank list as the central worker", () => {
    expect(parseWorkerLabels("")).toEqual({ labels: [], any: false, central: true });
  });

  it("keeps named pools and a star", () => {
    expect(parseWorkerLabels(" acme, lan, * ")).toEqual({ labels: ["acme", "lan"], any: true, central: false });
  });
});

describe("workflow visibility", () => {
  const acme = { tenantMode: "one", tenantId: "acme" };
  it("hides another customer's workflow from a member", () => {
    expect(workflowVisible(acme, ["other"], false)).toBe(false);
    expect(workflowVisible(acme, ["acme"], false)).toBe(true);
  });

  it("leaves shared workflows visible", () => {
    expect(workflowVisible({ tenantMode: "each", tenantId: null }, ["acme"], false)).toBe(true);
    expect(workflowVisible(acme, [], false)).toBe(true);
    expect(workflowVisible(acme, ["other"], true)).toBe(true);
  });
});
