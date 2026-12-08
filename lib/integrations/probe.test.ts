import { describe, expect, it } from "vitest";
import { describeProbe, probeBaseUrl } from "./probe";

describe("describeProbe", () => {
  it("treats a 2xx as connected and a 401 as a refused credential", () => {
    expect(describeProbe(204, null).ok).toBe(true);
    expect(describeProbe(401, null).tone).toBe("warn");
    expect(describeProbe(302, null).ok).toBe(false);
    expect(describeProbe(null, "nope").ok).toBe(false);
  });
});

describe("probeBaseUrl", () => {
  it("does not call the network for a private address when that is disallowed", async () => {
    let called = false;
    const report = await probeBaseUrl({
      baseUrl: "http://127.0.0.1:9",
      allowPrivateNetwork: false,
      headers: new Headers(),
      fetchImpl: (async () => {
        called = true;
        return new Response(null, { status: 200 });
      }) as typeof fetch,
    });
    expect(called).toBe(false);
    expect(report.ok).toBe(false);
  });
});
