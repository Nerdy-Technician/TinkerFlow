import { describe, expect, it } from "vitest";
import { specFromForm } from "./submit";

describe("specFromForm", () => {
  it("re-reads a pack's own spec from pack:<slug>", async () => {
    const form = new FormData();
    form.set("specUrl", "pack:ntfy");
    const result = await specFromForm(form);
    expect(result.sourceUrl).toBe("pack:ntfy");
    expect(result.parsed.operations.map((operation) => operation.operationId).sort()).toEqual(["publish", "publish_text"]);
  });

  it("refuses an unknown pack", async () => {
    const form = new FormData();
    form.set("specUrl", "pack:nope");
    await expect(specFromForm(form)).rejects.toThrow("There is no pack called nope.");
  });
});
