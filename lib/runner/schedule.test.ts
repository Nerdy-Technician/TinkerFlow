import { describe, expect, it } from "vitest";
import { isCronDue } from "./schedule";

describe("isCronDue", () => {
  const now = new Date("2026-12-08T05:30:10Z");

  it("is due during the matching minute and only once", () => {
    expect(isCronDue("30 5 * * *", now, null)).toBe(true);
    expect(isCronDue("30 5 * * *", now, new Date("2026-12-08T05:30:00Z"))).toBe(false);
  });

  it("is not due in a different minute", () => {
    expect(isCronDue("0 5 * * *", now, null)).toBe(false);
  });

  it("rejects a bad expression", () => {
    expect(isCronDue("not a cron", now, null)).toBe(false);
  });
});
