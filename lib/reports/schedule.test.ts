import { describe, expect, it } from "vitest";
import { parseRecipients, reportDue, reportText } from "./schedule";

describe("tenant reports", () => {
  const monday = new Date("2026-12-21T09:00:00Z");
  it("sends weekly reports on Monday mornings, once", () => {
    expect(reportDue("weekly", null, monday)).toBe(true);
    expect(reportDue("weekly", new Date("2026-12-21T08:01:00Z"), monday)).toBe(false);
    expect(reportDue("weekly", new Date("2026-12-14T08:01:00Z"), monday)).toBe(true);
    expect(reportDue("weekly", null, new Date("2026-12-21T07:00:00Z"))).toBe(false);
    expect(reportDue("weekly", null, new Date("2026-12-22T09:00:00Z"))).toBe(false);
    expect(reportDue("off", null, monday)).toBe(false);
  });

  it("sends monthly reports on the 1st", () => {
    expect(reportDue("monthly", null, new Date("2027-01-01T10:00:00Z"))).toBe(true);
    expect(reportDue("monthly", null, monday)).toBe(false);
  });

  it("keeps only real, unique addresses", () => {
    expect(parseRecipients("a@x.test, A@x.test; nope b@y.test")).toEqual(["a@x.test", "b@y.test"]);
  });

  it("writes a plain summary", () => {
    const { subject, text } = reportText({
      tenant: "Acme",
      instance: "TinkerFlow",
      days: 7,
      link: "https://tf.example/tenants/1/report",
      report: { totals: { runs: 10, succeeded: 9, failed: 1, minutes: 135 }, topWorkflows: [{ name: "Onboard user", runs: 3, minutes: 60 }] },
    });
    expect(subject).toBe("Acme: 2.3 h saved in the last 7 days");
    expect(text).toContain("Success rate: 90%");
    expect(text).toContain("- Onboard user: 3 runs, 1 h saved");
  });
});
