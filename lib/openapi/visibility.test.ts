import { describe, expect, it } from "vitest";
import { operationIsNoisy } from "./visibility";

describe("operationIsNoisy", () => {
  it("hides unsecured operations, static files, and login routes", () => {
    expect(operationIsNoisy({ path: "/api/v3/queue", security: [{ apiKey: [] }], globalSecurity: [{ apiKey: [] }] })).toBe(false);
    expect(operationIsNoisy({ path: "/api/v3/queue", globalSecurity: [{ apiKey: [] }] })).toBe(false);
    expect(operationIsNoisy({ path: "/api/v3/queue", security: [], globalSecurity: [{ apiKey: [] }] })).toBe(true);
    expect(operationIsNoisy({ path: "/login", security: [{ apiKey: [] }] })).toBe(true);
    expect(operationIsNoisy({ path: "/content/{path}", tags: ["StaticResource"], security: [{ apiKey: [] }] })).toBe(true);
  });
});
