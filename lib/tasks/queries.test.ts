import { describe, expect, it } from "vitest";
import { assignedTo, mayDecideTask } from "./queries";

describe("assignedTo", () => {
  it("matches any listed address, ignoring case", () => {
    expect(assignedTo({ to: "ops@acme.test, Ada@Acme.test" }, "ada@acme.test")).toBe(true);
    expect(assignedTo({ to: "ops@acme.test" }, "ada@acme.test")).toBe(false);
    expect(assignedTo(null, "ada@acme.test")).toBe(false);
  });

  it("lets named people and operators decide, not other viewers", () => {
    expect(mayDecideTask({ email: "ada@acme.test", role: "viewer" }, { to: "ada@acme.test" })).toBe(true);
    expect(mayDecideTask({ email: "bob@acme.test", role: "viewer" }, { to: "ada@acme.test" })).toBe(false);
    expect(mayDecideTask({ email: "bob@acme.test", role: "operator" }, { to: "ada@acme.test" })).toBe(true);
  });
});
