import { describe, expect, it } from "vitest";
import { parseSpec } from "../openapi/parse";
import { renderTemplate } from "../runner/template";
import { catalog } from "../store/catalog";
import { validateEdges } from "../workflows/graph";
import { resolveSteps, type OperationRef } from "../workflows/portable";
import { formFieldTypes } from "../workflows/types";
import { bundles } from "./catalog";

async function packOperations(): Promise<OperationRef[]> {
  const refs: OperationRef[] = [];
  for (const app of catalog) {
    if (app.spec.kind !== "inline") continue;
    const parsed = await parseSpec(JSON.stringify(app.spec.document));
    for (const operation of parsed.operations) refs.push({ id: `${app.slug}:${operation.operationId}`, app: app.slug, operationId: operation.operationId });
  }
  return refs;
}

describe("bundles", () => {
  it("only use actions their packs have, and say which apps they need", async () => {
    const refs = await packOperations();
    for (const bundle of bundles) {
      for (const workflow of bundle.workflows) {
        expect(() => resolveSteps(workflow.steps, refs), `${bundle.slug} / ${workflow.name}`).not.toThrow();
        const used = workflow.steps.filter((step) => (step.kind ?? "action") === "action").map((step) => step.app);
        for (const app of used) expect(bundle.apps, bundle.slug).toContain(app);
      }
    }
  });

  it("link their steps validly and use known form field types", () => {
    for (const bundle of bundles) {
      for (const workflow of bundle.workflows) {
        expect(validateEdges(workflow.edges, new Set(workflow.steps.map((step) => step.stepKey))), workflow.name).toBeNull();
        for (const field of workflow.formFields ?? []) expect(formFieldTypes).toContain(field.type);
      }
    }
  });

  it("write expressions that parse", () => {
    const context = { trigger: { body: { upn: "a@b.test", firstName: "A", lastName: "B", usageLocation: "gb", subject: "s", from: "f", text: "t" } }, steps: {}, vars: {}, item: { assignedLicenses: [], id: "1" } };
    for (const bundle of bundles) {
      for (const workflow of bundle.workflows) {
        for (const step of workflow.steps) expect(() => renderTemplate({ input: step.input, config: step.config }, context), `${workflow.name} / ${step.stepKey}`).not.toThrow();
      }
    }
  });

  it("have unique slugs", () => {
    expect(new Set(bundles.map((bundle) => bundle.slug)).size).toBe(bundles.length);
  });
});
