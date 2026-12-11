import { describe, expect, it } from "vitest";
import { healthState, poolsFrom } from "./health";

describe("poolsFrom", () => {
  it("always lists the default pool and counts online workers per label", () => {
    expect(
      poolsFrom([
        { labels: "", online: true },
        { labels: "acme, lab", online: true },
        { labels: "acme", online: false },
      ]),
    ).toEqual([
      { name: "", online: 1 },
      { name: "acme", online: 1 },
      { name: "lab", online: 1 },
    ]);
  });
});

describe("healthState", () => {
  it("is down when runs wait and no worker is online", () => {
    expect(healthState(0, 3, 10)).toBe("down");
    expect(healthState(0, 0, null)).toBe("idle");
  });

  it("flags a backlog when the oldest run has waited over five minutes", () => {
    expect(healthState(2, 4, 600)).toBe("backlog");
    expect(healthState(2, 4, 30)).toBe("ok");
  });
});
