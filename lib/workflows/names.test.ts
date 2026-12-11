import { describe, expect, it } from "vitest";
import { nextName } from "./names";

describe("nextName", () => {
  it("uses the base name when it is free", () => {
    expect(nextName("New form", ["Onboarding"])).toBe("New form");
  });

  it("numbers the next one", () => {
    expect(nextName("New form", ["New form"])).toBe("New form 2");
    expect(nextName("New form", ["new form", "New form 2", "New form 4"])).toBe("New form 3");
  });
});
