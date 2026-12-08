import { describe, expect, it } from "vitest";
import { credentialUses } from "./credential-uses";

describe("credentialUses", () => {
  it("lists each credential once, with the first step that uses it", () => {
    expect(
      credentialUses([
        { key: "a", credentialId: "c1" },
        { key: "b", credentialId: null },
        { key: "c", credentialId: "c1" },
        { key: "d", credentialId: "c2" },
      ]),
    ).toEqual([
      { credentialId: "c1", stepKey: "a" },
      { credentialId: "c2", stepKey: "d" },
    ]);
  });
});
