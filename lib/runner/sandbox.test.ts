import { describe, expect, it } from "vitest";
import { runSandboxedJavaScript } from "./sandbox";

describe("runSandboxedJavaScript", () => {
  it("returns a value", async () => {
    expect(await runSandboxedJavaScript("return input.a + 1", { a: 1 }, null)).toBe(2);
  });

  it("exposes item", async () => {
    expect(await runSandboxedJavaScript("return item.x", {}, { x: "y" })).toBe("y");
  });

  it("cannot reach the host", async () => {
    expect(await runSandboxedJavaScript("return typeof process", {}, null)).toBe("undefined");
    expect(await runSandboxedJavaScript('return input.constructor.constructor("return typeof process")()', {}, null)).toBe("undefined");
  });

  it("stops runaway code", async () => {
    await expect(runSandboxedJavaScript("while(true){}", {}, null)).rejects.toThrow(/longer than 1 second/);
  });

  it("caps memory", async () => {
    await expect(runSandboxedJavaScript('const a=[]; while(true) a.push(new Array(1000000).fill(a.length));', {}, null)).rejects.toThrow(/out of memory/);
  });

  it("turns undefined into null", async () => {
    expect(await runSandboxedJavaScript("return undefined", {}, null)).toBeNull();
  });

  it("rejects results that are not JSON", async () => {
    await expect(runSandboxedJavaScript("const a={}; a.a=a; return a", {}, null)).rejects.toThrow(/isn't JSON/);
  });

  it("keeps the size cap", async () => {
    await expect(runSandboxedJavaScript("x".repeat(16_001), {}, null)).rejects.toThrow("Code is longer than 16KB.");
  });

  it("surfaces thrown errors", async () => {
    await expect(runSandboxedJavaScript('throw new Error("boom")', {}, null)).rejects.toThrow("boom");
  });
});
