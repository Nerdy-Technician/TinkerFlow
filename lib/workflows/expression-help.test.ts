import { describe, expect, it } from "vitest";
import { samplePaths, suggestAt } from "./expression-help";

const paths = samplePaths({ trigger: { body: { id: 1, user: { email: "a@x" } } }, steps: { list: { json: [{ id: 1 }] } } });

describe("expression help", () => {
  it("lists paths from sample data", () => {
    expect(paths).toContain("trigger.body.user.email");
    expect(paths).toContain("steps.list.json.0.id");
  });

  it("suggests paths inside a placeholder", () => {
    const text = "Hi {{ trigger.body.u";
    expect(suggestAt(text, text.length, paths).map((item) => item.label)).toEqual(["trigger.body.user", "trigger.body.user.email"]);
    expect(suggestAt(text, text.length, paths)[0]?.from).toBe(text.length - "trigger.body.u".length);
  });

  it("suggests filters after a pipe", () => {
    const text = "{{ trigger.body.id | up";
    expect(suggestAt(text, text.length, paths).map((item) => item.label)).toEqual(["upper"]);
  });

  it("offers nothing outside a placeholder", () => {
    expect(suggestAt("plain text", 10, paths)).toEqual([]);
    expect(suggestAt("{{ a }} b", 9, paths)).toEqual([]);
  });
});
