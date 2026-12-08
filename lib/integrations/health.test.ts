import { describe, expect, it } from "vitest";
import { chooseHealthPath, joinBasePath } from "./health";

describe("chooseHealthPath", () => {
  it("prefers system status over the server root", () => {
    const path = chooseHealthPath({
      paths: {
        "/": { get: {} },
        "/api/v3/queue/status": { get: {} },
        "/api/v3/system/status": { get: {} },
      },
    });
    expect(path).toBe("/api/v3/system/status");
  });

  it("skips operations that need an id", () => {
    expect(chooseHealthPath({ paths: { "/api/v3/series/{id}": { get: { parameters: [{ in: "path", required: true }] } } } })).toBeNull();
  });
});

describe("joinBasePath", () => {
  it("keeps a base path and adds the health path", () => {
    expect(joinBasePath("https://tv.example/sonarr", "/api/v3/system/status").toString()).toBe("https://tv.example/sonarr/api/v3/system/status");
  });
});
