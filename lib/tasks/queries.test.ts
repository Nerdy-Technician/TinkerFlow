import { describe, expect, it } from "vitest";
import { assignedTo } from "./queries";

describe("assignedTo", () => {
  it("matches any listed address, ignoring case", () => {
    expect(assignedTo({ to: "ops@acme.test, Ada@Acme.test" }, "ada@acme.test")).toBe(true);
    expect(assignedTo({ to: "ops@acme.test" }, "ada@acme.test")).toBe(false);
    expect(assignedTo(null, "ada@acme.test")).toBe(false);
  });
});
