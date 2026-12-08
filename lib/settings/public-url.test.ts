import { describe, expect, it } from "vitest";
import { publicUrlReadyForOutside, resolvePublicUrl } from "./public-url";

describe("public URL", () => {
  it("accepts localhost http and requires https for other hosts", () => {
    expect(publicUrlReadyForOutside("http://localhost:3000").ok).toBe(true);
    expect(publicUrlReadyForOutside("https://flow.example.com").ok).toBe(true);
    expect(publicUrlReadyForOutside("http://flow.example.com").ok).toBe(false);
  });

  it("falls back when the configured value is not a URL", () => {
    expect(resolvePublicUrl("")).toMatch(/^https?:\/\//);
    expect(resolvePublicUrl("not a url")).toBe("http://localhost:3000");
  });
});
