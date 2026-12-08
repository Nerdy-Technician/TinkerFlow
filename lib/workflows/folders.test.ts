import { describe, expect, it } from "vitest";
import { folderTree, inFolder, normalizeFolder } from "./folders";

describe("normalizeFolder", () => {
  it("trims each level and joins with ' / '", () => {
    expect(normalizeFolder("  Customers/Acme  ")).toBe("Customers / Acme");
    expect(normalizeFolder("a // b")).toBe("a / b");
    expect(normalizeFolder("   ")).toBe("");
  });
});

describe("folderTree", () => {
  it("nests folders and counts workflows including subfolders", () => {
    const tree = folderTree(["Customers / Acme", "Customers / Globex", "Customers / Acme", "Ops", ""]);
    expect(tree).toEqual([
      {
        path: "Customers",
        name: "Customers",
        count: 3,
        children: [
          { path: "Customers / Acme", name: "Acme", count: 2, children: [] },
          { path: "Customers / Globex", name: "Globex", count: 1, children: [] },
        ],
      },
      { path: "Ops", name: "Ops", count: 1, children: [] },
    ]);
  });
});

describe("inFolder", () => {
  it("matches the folder and everything under it", () => {
    expect(inFolder("Customers / Acme", "Customers")).toBe(true);
    expect(inFolder("Customers / Acme", "Customers / Acme")).toBe(true);
    expect(inFolder("Customers Extra", "Customers")).toBe(false);
    expect(inFolder("", null)).toBe(true);
    expect(inFolder("Ops", "")).toBe(false);
    expect(inFolder("", "")).toBe(true);
  });
});
