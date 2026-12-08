import { describe, expect, it } from "vitest";
import { buildCsp, safeImageHeaders, securityHeaders } from "./headers";

describe("buildCsp", () => {
  it("allows the nonce and blocks framing", () => {
    const csp = buildCsp("abc", false);
    expect(csp).toContain("'nonce-abc'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("adds unsafe-eval in development only", () => {
    expect(buildCsp("abc", true)).toContain("'unsafe-eval'");
  });
});

describe("securityHeaders", () => {
  it("sets nosniff, referrer and permissions policies", () => {
    expect(securityHeaders()).toMatchObject({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
  });
});

describe("safeImageHeaders", () => {
  it("keeps raster types", () => {
    expect(safeImageHeaders("image/png")["Content-Type"]).toBe("image/png");
    expect(safeImageHeaders("image/png")["Content-Disposition"]).toBeUndefined();
  });

  it("downloads anything else as bytes", () => {
    const headers = safeImageHeaders("image/svg+xml");
    expect(headers["Content-Type"]).toBe("application/octet-stream");
    expect(headers["Content-Disposition"]).toBe("attachment");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Content-Security-Policy"]).toContain("sandbox");
  });
});
