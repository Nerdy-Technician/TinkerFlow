import { describe, expect, it } from "vitest";
import { canDecide } from "./approve";

const base = { needSignIn: false, approver: null as string | null, startedBy: "", inScope: true };

describe("canDecide", () => {
  it("keeps anonymous links working when sign-in isn't required", () => {
    expect(canDecide(base)).toBeNull();
  });

  it("asks for sign-in when required", () => {
    expect(canDecide({ ...base, needSignIn: true })).toBe("Sign in to decide this approval.");
  });

  it("refuses the person who started the run", () => {
    expect(canDecide({ ...base, needSignIn: true, approver: "a@x", startedBy: "a@x" })).toBe("Someone other than the person who started this run has to approve it.");
  });

  it("lets anyone signed in decide a run a trigger started", () => {
    expect(canDecide({ ...base, needSignIn: true, approver: "a@x" })).toBeNull();
  });

  it("refuses approvers outside the run's tenant", () => {
    expect(canDecide({ ...base, needSignIn: true, approver: "b@x", inScope: false })).toBe("This approval belongs to another customer.");
  });
});
