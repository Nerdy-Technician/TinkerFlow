import { describe, expect, it } from "vitest";
import { emptyHistory, record, redo, runSummary, runsPerDay, shouldRecord, undo } from "./editor-state";

describe("undo history", () => {
  it("undoes and redoes snapshots", () => {
    let history = emptyHistory<number>();
    history = record(history, 1);
    history = record(history, 2);
    const back = undo(history, 3);
    expect(back?.value).toBe(2);
    const forward = redo(back!.history, 2);
    expect(forward?.value).toBe(3);
  });

  it("forgets redo after a new change and keeps at most 50 steps", () => {
    let history = emptyHistory<number>();
    for (let index = 0; index < 60; index += 1) history = record(history, index);
    expect(history.past).toHaveLength(50);
    const back = undo(history, 99)!;
    expect(record(back.history, 7).future).toEqual([]);
  });

  it("has nothing to undo at the start", () => {
    expect(undo(emptyHistory<number>(), 1)).toBeNull();
    expect(redo(emptyHistory<number>(), 1)).toBeNull();
  });
});

describe("runSummary", () => {
  it("counts steps that ran and steps that didn't", () => {
    expect(runSummary(["a", "b", "c", "d"], [{ stepKey: "a", status: "succeeded" }, { stepKey: "b", status: "failed" }])).toEqual({ succeeded: 1, failed: 1, skipped: 2, total: 4 });
  });

  it("counts a step once even when a loop ran it many times", () => {
    expect(runSummary(["a"], [{ stepKey: "a", status: "succeeded" }, { stepKey: "a", status: "failed" }])).toEqual({ succeeded: 0, failed: 1, skipped: 0, total: 1 });
  });
});

describe("runsPerDay", () => {
  it("buckets the last 14 days, oldest first", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const days = runsPerDay([new Date("2026-12-08T01:00:00Z"), new Date("2026-12-08T02:00:00Z"), new Date("2026-12-01T05:00:00Z"), new Date("2026-11-01T00:00:00Z")], now);
    expect(days).toHaveLength(14);
    expect(days.at(-1)).toEqual({ day: "2026-12-08", count: 2 });
    expect(days.find((item) => item.day === "2026-12-01")?.count).toBe(1);
    expect(days.reduce((sum, item) => sum + item.count, 0)).toBe(3);
  });
});

describe("shouldRecord", () => {
  it("always records structural changes", () => {
    expect(shouldRecord({ key: undefined, at: 1000 }, undefined, 1100)).toBe(true);
  });

  it("merges quick typing in the same field only", () => {
    expect(shouldRecord({ key: "step:0:config", at: 1000 }, "step:0:config", 1500)).toBe(false);
    expect(shouldRecord({ key: "step:0:config", at: 1000 }, "step:0:retries", 1500)).toBe(true);
    expect(shouldRecord({ key: "step:0:config", at: 1000 }, "step:0:config", 2500)).toBe(true);
    expect(shouldRecord(null, "step:0:config", 1000)).toBe(true);
  });
});
