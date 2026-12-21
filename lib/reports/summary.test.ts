import { describe, expect, it } from "vitest";
import { fillDays, formatMinutes, parseRange, rangeStart, successRate } from "./summary";

describe("time-saved report helpers", () => {
  it("accepts only the offered ranges", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("12")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
  });

  it("starts the range at UTC midnight, counting today", () => {
    expect(rangeStart(7, new Date("2026-12-21T15:30:00Z")).toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("shows minutes under an hour and hours above", () => {
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(90)).toBe("1.5 h");
    expect(formatMinutes(6000)).toBe("100 h");
  });

  it("works out success over finished runs", () => {
    expect(successRate(0, 0)).toBeNull();
    expect(successRate(9, 1)).toBe(90);
  });

  it("fills days with no runs", () => {
    const days = fillDays([{ day: "2026-12-16", minutes: 30, runs: 2 }], new Date("2026-12-15T00:00:00Z"), 3);
    expect(days).toEqual([
      { day: "2026-12-15", minutes: 0, runs: 0 },
      { day: "2026-12-16", minutes: 30, runs: 2 },
      { day: "2026-12-17", minutes: 0, runs: 0 },
    ]);
  });
});
