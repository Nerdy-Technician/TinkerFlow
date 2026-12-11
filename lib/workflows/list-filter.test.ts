import { describe, expect, it } from "vitest";
import { filterWorkflows, type ListFilter } from "./list-filter";

const rows = [
  { name: "Wazuh sync", trigger: "cron", folder: "Ops / Security", tags: ["rmm"], apps: [{ id: "tac", name: "Tactical RMM" }, { id: "wz", name: "Wazuh" }], lastStatus: "failed", template: false },
  { name: "Radarr check", trigger: "manual", folder: "", tags: [], apps: [{ id: "rad", name: "Radarr" }], lastStatus: "succeeded", template: false },
  { name: "Onboard", trigger: "form", folder: "Customers / Acme", tags: ["rmm", "onboarding"], apps: [{ id: "tac", name: "Tactical RMM" }], lastStatus: null, template: true },
];
const none: ListFilter = { folder: null, apps: [], trigger: "all", tag: "", status: "all", query: "" };

describe("filterWorkflows", () => {
  it("shows everything with no filter", () => {
    expect(filterWorkflows(rows, none)).toHaveLength(3);
  });

  it("filters by app: workflows using every chosen app", () => {
    expect(filterWorkflows(rows, { ...none, apps: ["tac"] }).map((row) => row.name)).toEqual(["Wazuh sync", "Onboard"]);
    expect(filterWorkflows(rows, { ...none, apps: ["tac", "wz"] }).map((row) => row.name)).toEqual(["Wazuh sync"]);
  });

  it("filters by folder, trigger, tag and status", () => {
    expect(filterWorkflows(rows, { ...none, folder: "Ops" }).map((row) => row.name)).toEqual(["Wazuh sync"]);
    expect(filterWorkflows(rows, { ...none, folder: "" }).map((row) => row.name)).toEqual(["Radarr check"]);
    expect(filterWorkflows(rows, { ...none, trigger: "template" }).map((row) => row.name)).toEqual(["Onboard"]);
    expect(filterWorkflows(rows, { ...none, tag: "onboarding" }).map((row) => row.name)).toEqual(["Onboard"]);
    expect(filterWorkflows(rows, { ...none, status: "failed" }).map((row) => row.name)).toEqual(["Wazuh sync"]);
    expect(filterWorkflows(rows, { ...none, status: "never" }).map((row) => row.name)).toEqual(["Onboard"]);
  });

  it("finds workflows with no steps", () => {
    const withSteps = rows.map((row, index) => ({ ...row, stepCount: index }));
    expect(filterWorkflows(withSteps, { ...none, empty: true }).map((row) => row.name)).toEqual(["Wazuh sync"]);
  });

  it("searches names, folders, tags and app names", () => {
    expect(filterWorkflows(rows, { ...none, query: "wazuh" }).map((row) => row.name)).toEqual(["Wazuh sync"]);
    expect(filterWorkflows(rows, { ...none, query: "acme" }).map((row) => row.name)).toEqual(["Onboard"]);
  });
});
