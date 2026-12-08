import { describe, expect, it } from "vitest";
import { parseSpec } from "../openapi/parse";
import { catalog } from "../store/catalog";
import { unknownActions } from "./curate";

describe("every pack", () => {
  it("curates only operations its spec has", async () => {
    for (const app of catalog.filter((item) => item.actions && item.spec.kind === "inline")) {
      if (app.spec.kind !== "inline") continue;
      const parsed = await parseSpec(JSON.stringify(app.spec.document));
      expect(unknownActions(app.actions, parsed.operations.map((operation) => operation.operationId)), app.slug).toEqual([]);
    }
  });

  it("keeps its inline operations visible, with a label on each", async () => {
    for (const app of catalog.filter((item) => item.spec.kind === "inline")) {
      if (app.spec.kind !== "inline") continue;
      const parsed = await parseSpec(JSON.stringify(app.spec.document));
      expect(parsed.operations.length, app.slug).toBeGreaterThan(0);
      for (const operation of parsed.operations) {
        expect(operation.hidden, `${app.slug} ${operation.operationId}`).toBe(false);
        expect(app.actions?.[operation.operationId]?.label, `${app.slug} ${operation.operationId}`).toBeTruthy();
      }
    }
  });

  it("ships inline specs that validate cleanly", async () => {
    for (const app of catalog.filter((item) => item.spec.kind === "inline")) {
      if (app.spec.kind !== "inline") continue;
      const parsed = await parseSpec(JSON.stringify(app.spec.document));
      expect(parsed.warnings, app.slug).toEqual([]);
    }
  });
});
