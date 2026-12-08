import { describe, expect, it } from "vitest";
import { describeInputs, hasFreeformBody, readField, writeField } from "./inputs";

const parameters = [
  { in: "path", name: "id", schema: { type: "integer" } },
  { in: "query", name: "state", schema: { type: "string", enum: ["open", "closed"] } },
  { in: "header", name: "X-Trace" },
  { in: "cookie", name: "ignored" },
];
const body = { type: "object", required: ["title"], properties: { title: { type: "string" }, urgent: { type: "boolean" } } };

describe("describeInputs", () => {
  it("lists parameters and top-level body properties", () => {
    const fields = describeInputs(parameters, body);
    expect(fields.map((field) => `${field.location}.${field.name}`)).toEqual([
      "path.id",
      "query.state",
      "headers.X-Trace",
      "body.title",
      "body.urgent",
    ]);
    expect(fields[0]?.required).toBe(true);
    expect(fields[1]?.options).toEqual(["open", "closed"]);
    expect(fields[3]?.required).toBe(true);
    expect(fields[4]?.required).toBe(false);
  });

  it("flags bodies without properties as freeform", () => {
    expect(hasFreeformBody({ type: "array" })).toBe(true);
    expect(hasFreeformBody(body)).toBe(false);
    expect(hasFreeformBody(null)).toBe(false);
  });
});

describe("writeField and readField", () => {
  const start = JSON.stringify({ path: {}, query: {}, body: {} });

  it("coerces typed values and keeps placeholders as strings", () => {
    let source = writeField(start, { location: "path", name: "id", type: "integer" }, "42")!;
    source = writeField(source, { location: "body", name: "urgent", type: "boolean" }, "true")!;
    source = writeField(source, { location: "body", name: "title", type: "string" }, "{{trigger.body.title}}")!;
    expect(JSON.parse(source)).toEqual({
      path: { id: 42 },
      query: {},
      body: { urgent: true, title: "{{trigger.body.title}}" },
    });
    expect(readField(source, "path", "id")).toBe("42");
    expect(readField(source, "body", "title")).toBe("{{trigger.body.title}}");
  });

  it("removes a field when cleared and refuses invalid JSON", () => {
    const source = writeField(JSON.stringify({ query: { state: "open" } }), { location: "query", name: "state", type: "string" }, "")!;
    expect(JSON.parse(source)).toEqual({ query: {} });
    expect(writeField("{ nope", { location: "query", name: "a", type: "string" }, "x")).toBeNull();
  });
});
