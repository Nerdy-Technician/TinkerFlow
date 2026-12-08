import { describe, expect, it } from "vitest";
import { assertIconUrl, catalogIconUrl, inspectIconUpload } from "./validate";

describe("catalogIconUrl", () => {
  it("builds allowlisted catalog urls", () => {
    expect(catalogIconUrl("dashboard", "plex", "svg")).toBe(
      "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/plex.svg",
    );
    expect(catalogIconUrl("selfh", "nextcloud", "png")).toBe(
      "https://cdn.jsdelivr.net/gh/selfhst/icons@main/png/nextcloud.png",
    );
  });

  it("rejects path tricks", () => {
    expect(() => catalogIconUrl("dashboard", "../etc", "svg")).toThrow(/not valid/);
    expect(() => catalogIconUrl("selfh", "ok", "gif")).toThrow(/format/);
  });
});

describe("assertIconUrl", () => {
  it("keeps http and https urls", () => {
    expect(assertIconUrl("https://cdn.example.com/a.svg")).toBe("https://cdn.example.com/a.svg");
  });

  it("rejects other schemes", () => {
    expect(() => assertIconUrl("javascript:alert(1)")).toThrow(/http/);
    expect(() => assertIconUrl("https://user:pass@example.com/a.png")).toThrow(/not valid/);
  });
});

describe("inspectIconUpload", () => {
  it("accepts a png and rejects an svg with a script", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(inspectIconUpload(png, "")).toBe("image/png");
    expect(() => inspectIconUpload(Buffer.from("<svg><script>alert(1)</script></svg>"), "image/svg+xml")).toThrow(/active/);
  });
});
