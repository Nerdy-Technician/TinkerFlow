import { describe, expect, it } from "vitest";
import { asTemplate, routeAlert, type AlertRoute } from "./route";

const route = (patch: Partial<AlertRoute>): AlertRoute => ({ id: patch.name ?? "r", name: "r", field: "", op: "equals", value: "", workflowId: "w", tenantField: "", enabled: true, ...patch });
const tenants = [{ id: "t1", name: "Acme Ltd", slug: "acme" }];

describe("alert routing", () => {
  it("takes the first matching enabled route", () => {
    const routes = [route({ name: "off", field: "severity", value: "critical", enabled: false }), route({ name: "critical", field: "severity", value: "critical" }), route({ name: "rest" })];
    expect(routeAlert({ severity: "critical" }, routes, tenants)?.route.name).toBe("critical");
    expect(routeAlert({ severity: "low" }, routes, tenants)?.route.name).toBe("rest");
    expect(routeAlert({ severity: "low" }, routes.slice(0, 2), tenants)).toBeNull();
  });

  it("works with filters and nested fields", () => {
    const routes = [route({ name: "disk", field: '{{ trigger.body.checks | where("type", "disk") | length }}', op: "gt", value: "0" })];
    expect(routeAlert({ checks: [{ type: "disk" }] }, routes, tenants)?.route.name).toBe("disk");
    expect(asTemplate("data.host")).toBe("{{ trigger.body.data.host }}");
  });

  it("finds the customer by slug or name, and says when it can't", () => {
    const routes = [route({ name: "all", tenantField: "client" })];
    expect(routeAlert({ client: "ACME" }, routes, tenants)?.tenant?.id).toBe("t1");
    expect(routeAlert({ client: "Acme Ltd" }, routes, tenants)?.tenant?.id).toBe("t1");
    expect(routeAlert({ client: "Globex" }, routes, tenants)?.tenantNote).toBe('No tenant called "globex".');
  });
});
