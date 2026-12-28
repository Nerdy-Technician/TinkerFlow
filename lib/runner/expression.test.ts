import { describe, expect, it } from "vitest";
import { evaluateExpression, expressionFilters } from "./expression";
import { renderTemplate } from "./template";

const scope = {
  trigger: { body: { name: "  ada lovelace ", tags: ["a", "b", "a"], count: "3", flag: "no", empty: "" } },
  steps: {
    list: {
      json: [
        { id: 1, status: "open", amount: 10, email: "a@x" },
        { id: 2, status: "closed", amount: 5, email: "b@x" },
        { id: 3, status: "open", amount: 2.5, email: "c@x" },
      ],
    },
  },
  vars: {},
};
const value = (source: string) => evaluateExpression(source, scope).value;

describe("expressions", () => {
  it("reads paths with dots and brackets", () => {
    expect(value("steps.list.json.0.id")).toBe(1);
    expect(value("steps.list.json[1].status")).toBe("closed");
    expect(evaluateExpression("steps.nope.json", scope).found).toBe(false);
  });

  it("reads literals", () => {
    expect(value('"he said \\"hi\\" | there"')).toBe('he said "hi" | there');
    expect(value("42")).toBe(42);
    expect(value("true")).toBe(true);
  });

  it("chains text filters", () => {
    expect(value("trigger.body.name | trim | title")).toBe("Ada Lovelace");
    expect(value('trigger.body.name | trim | replace(" ", "-") | upper')).toBe("ADA-LOVELACE");
    expect(value('trigger.body.empty | default("n/a")')).toBe("n/a");
    expect(value('trigger.body.missing | default(trigger.body.count)')).toBe("3");
  });

  it("works on lists", () => {
    expect(value('steps.list.json | where("status", "open") | length')).toBe(2);
    expect(value('steps.list.json | map("email") | join(", ")')).toBe("a@x, b@x, c@x");
    expect(value('steps.list.json | sum("amount")')).toBe(17.5);
    expect(value('steps.list.json | sort("amount") | first')).toEqual({ id: 3, status: "open", amount: 2.5, email: "c@x" });
    expect(value("trigger.body.tags | unique")).toEqual(["a", "b"]);
    expect(value('trigger.body.tags | contains("b")')).toBe(true);
  });

  it("converts types", () => {
    expect(value("trigger.body.count | number")).toBe(3);
    expect(value("trigger.body.flag | bool")).toBe(false);
    expect(value("10.456 | round(1)")).toBe(10.5);
    expect(value('"héllo" | b64encode | b64decode')).toBe("héllo");
    expect(value('"2026-12-21T09:05:00Z" | date("DD/MM/YYYY HH:mm")')).toBe("21/12/2026 09:05");
  });

  it("explains mistakes", () => {
    expect(() => value("trigger.body.name | shout")).toThrow('Unknown filter "shout"');
    expect(() => value('trigger.body.name | default("oops)')).toThrow("A quote isn't closed");
    expect(() => value("trigger body")).toThrow("Can't read");
    expect(() => value('"abc" | number')).toThrow("isn't a number");
  });

  it("documents every filter with an example", () => {
    for (const filter of expressionFilters) expect(filter.example.startsWith("|")).toBe(true);
  });
});

describe("templates with filters", () => {
  it("keeps the type when the whole string is one placeholder", () => {
    expect(renderTemplate('{{ steps.list.json | where("status", "open") | map("id") }}', scope)).toEqual([1, 3]);
  });

  it("writes text, with objects as JSON", () => {
    expect(renderTemplate("Hi {{ trigger.body.name | trim | title }}, {{ steps.list.json | length }} items: {{ steps.list.json.0 }}", scope)).toBe(
      'Hi Ada Lovelace, 3 items: {"id":1,"status":"open","amount":10,"email":"a@x"}',
    );
  });

  it("still treats a missing path as empty", () => {
    expect(renderTemplate("x{{ trigger.body.missing }}y", scope)).toBe("xy");
    expect(renderTemplate("{{ trigger.body.missing }}", scope)).toBeNull();
  });
});
