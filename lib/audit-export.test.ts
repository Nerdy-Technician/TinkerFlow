import { describe, expect, it } from "vitest";
import { toCsv } from "./audit-export";

const row = (overrides: Partial<{ actor: string; action: string; target: string; detail: unknown }> = {}) => ({
  createdAt: new Date("2026-12-08T10:00:00.000Z"),
  actor: "a@example.com",
  action: "run.started",
  target: "wf",
  detail: { runId: "r1" },
  ...overrides,
});

describe("toCsv", () => {
  it("writes a header and ISO times", () => {
    const lines = toCsv([row()]).split("\r\n");
    expect(lines[0]).toBe("time,actor,action,target,detail");
    expect(lines[1]).toBe('2026-12-08T10:00:00.000Z,a@example.com,run.started,wf,"{""runId"":""r1""}"');
  });

  it("quotes commas, quotes and newlines", () => {
    expect(toCsv([row({ target: 'a,"b"\nc' })]).split("\r\n")[1]).toContain('"a,""b""\nc"');
  });

  it("defuses spreadsheet formulas", () => {
    for (const start of ["=", "+", "-", "@"]) {
      expect(toCsv([row({ target: `${start}cmd` })]).split("\r\n")[1]).toContain(`'${start}cmd`);
    }
  });
});
