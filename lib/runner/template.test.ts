import { describe, expect, it } from "vitest";
import { renderTemplate } from "./template";

const context = {
  trigger: { body: { id: "t-1", subject: "Lamp out" } },
  steps: {
    fetch: { json: { ticket: { id: "t-1", status: "open" }, count: 2 } },
  },
};

describe("renderTemplate", () => {
  it("substitutes trigger and step paths inside strings", () => {
    expect(renderTemplate("ticket {{trigger.body.id}} is {{steps.fetch.json.ticket.status}}", context)).toBe(
      "ticket t-1 is open",
    );
  });

  it("keeps the original type when a string is only a placeholder", () => {
    expect(renderTemplate("{{steps.fetch.json.count}}", context)).toBe(2);
    expect(renderTemplate("{{steps.fetch.json.ticket}}", context)).toEqual({ id: "t-1", status: "open" });
  });

  it("walks objects and arrays", () => {
    expect(
      renderTemplate(
        { path: { id: "{{trigger.body.id}}" }, body: { subject: "{{trigger.body.subject}}" }, tags: ["{{trigger.body.id}}"] },
        context,
      ),
    ).toEqual({
      path: { id: "t-1" },
      body: { subject: "Lamp out" },
      tags: ["t-1"],
    });
  });

  it("uses null when a whole-string placeholder is missing", () => {
    expect(renderTemplate("{{trigger.body.missing}}", context)).toBeNull();
    expect(renderTemplate("id={{trigger.body.missing}}", context)).toBe("id=");
  });
});
