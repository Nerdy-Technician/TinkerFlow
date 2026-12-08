import { describe, expect, it } from "vitest";
import { fieldVisible, joinApiUrl, pickPath, rowsFrom, staticChoices } from "./choices";
import type { FormField } from "../workflows/types";

describe("form choices", () => {
  it("reads value|label lines", () => {
    expect(staticChoices("open|Open\nclosed")).toEqual([
      { value: "open", label: "Open" },
      { value: "closed", label: "closed" },
    ]);
  });

  it("finds a list inside an object", () => {
    expect(rowsFrom({ data: [{ id: 1, client: { name: "Ada" } }] }, "")).toEqual([{ id: 1, client: { name: "Ada" } }]);
    expect(pickPath({ client: { name: "Ada" } }, "client.name")).toBe("Ada");
  });

  it("joins a base path and an operation path", () => {
    expect(joinApiUrl("https://radarr.example/api", "/v3/movie")).toBe("https://radarr.example/api/v3/movie");
  });

  it("hides a field until another answer matches", () => {
    const field = { key: "detail", label: "Detail", type: "text", required: true, showWhen: { field: "kind", equals: "other" } } as FormField;
    expect(fieldVisible(field, { kind: "bug" })).toBe(false);
    expect(fieldVisible(field, { kind: "other" })).toBe(true);
    expect(fieldVisible({ ...field, showWhen: undefined }, {})).toBe(true);
  });
});
