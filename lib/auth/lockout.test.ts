import { describe, expect, it } from "vitest";
import { withLockout, type Limiter } from "./lockout";

function fakeLimiter(limit: number) {
  const counts = new Map<string, number>();
  const events: string[] = [];
  const limiter: Limiter = {
    limit,
    hit: async (bucket) => {
      const hits = (counts.get(bucket) ?? 0) + 1;
      counts.set(bucket, hits);
      return { allowed: hits <= limit, hits };
    },
    clear: async (bucket) => {
      counts.delete(bucket);
      events.push("cleared");
    },
    onLocked: async () => {
      events.push("locked");
    },
  };
  return { limiter, counts, events };
}

describe("withLockout", () => {
  it("counts before the attempt runs, so parallel guesses are counted", async () => {
    const { limiter, counts } = fakeLimiter(10);
    await withLockout("a", limiter, async () => null);
    expect(counts.get("login:a")).toBe(1);
  });

  it("clears only after the whole attempt succeeds", async () => {
    const { limiter, counts, events } = fakeLimiter(10);
    await withLockout("a", limiter, async () => null);
    await expect(
      withLockout("a", limiter, async () => {
        throw new Error("totp_wrong");
      }),
    ).rejects.toThrow("totp_wrong");
    expect(counts.get("login:a")).toBe(2);
    expect(await withLockout("a", limiter, async () => "ok")).toBe("ok");
    expect(events).toEqual(["cleared"]);
  });

  it("refuses once over the limit, without running the attempt, and records the lock once", async () => {
    const { limiter, events } = fakeLimiter(2);
    let ran = 0;
    const attempt = async () => {
      ran += 1;
      return null;
    };
    await withLockout("a", limiter, attempt);
    await withLockout("a", limiter, attempt);
    await expect(withLockout("a", limiter, attempt)).rejects.toThrow("locked");
    await expect(withLockout("a", limiter, attempt)).rejects.toThrow("locked");
    expect(ran).toBe(2);
    expect(events).toEqual(["locked"]);
  });
});
