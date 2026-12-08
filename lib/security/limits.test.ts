import { describe, expect, it } from "vitest";
import { clientIp, decideWindow } from "./limits";

const t0 = new Date("2026-12-08T12:00:00Z");
const later = (ms: number) => new Date(t0.getTime() + ms);

describe("decideWindow", () => {
  it("allows the first hit", () => {
    expect(decideWindow(null, t0, 60_000, 60)).toEqual({ allowed: true, next: { windowStart: t0, hits: 1 }, retryAfterSec: 0 });
  });

  it("refuses past the limit with the time left", () => {
    const decision = decideWindow({ windowStart: t0, hits: 60 }, later(20_000), 60_000, 60);
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterSec).toBe(40);
  });

  it("starts a new window once the old one is over", () => {
    expect(decideWindow({ windowStart: t0, hits: 99 }, later(61_000), 60_000, 60)).toEqual({ allowed: true, next: { windowStart: later(61_000), hits: 1 }, retryAfterSec: 0 });
  });
});

describe("clientIp", () => {
  it("takes the address the nearest trusted proxy saw", () => {
    const headers = new Headers({ "x-forwarded-for": "spoofed, 1.2.3.4" });
    expect(clientIp(headers, 1)).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "spoofed, 1.2.3.4, 10.0.0.2" }), 2)).toBe("1.2.3.4");
  });

  it("ignores forwarded headers when no proxy is trusted", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" }), 0)).toBe("unknown");
  });

  it("falls back to x-real-ip when the chain is shorter than the trusted hops", () => {
    expect(clientIp(new Headers({ "x-real-ip": "5.6.7.8" }), 1)).toBe("5.6.7.8");
    expect(clientIp(new Headers(), 1)).toBe("unknown");
  });
});
