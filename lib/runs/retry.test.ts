import { describe, expect, it } from "vitest";
import { retryPlan } from "./retry";

describe("retryPlan", () => {
  it("never retries when retries are off", () => {
    expect(retryPlan({ attempt: 1, retries: 0, baseDelaySeconds: 60 })).toEqual({ retry: false });
  });

  it("doubles the wait each attempt and stops after the last retry", () => {
    expect(retryPlan({ attempt: 1, retries: 3, baseDelaySeconds: 30 })).toEqual({ retry: true, delaySeconds: 30 });
    expect(retryPlan({ attempt: 2, retries: 3, baseDelaySeconds: 30 })).toEqual({ retry: true, delaySeconds: 60 });
    expect(retryPlan({ attempt: 3, retries: 3, baseDelaySeconds: 30 })).toEqual({ retry: true, delaySeconds: 120 });
    expect(retryPlan({ attempt: 4, retries: 3, baseDelaySeconds: 30 })).toEqual({ retry: false });
  });

  it("caps the wait at an hour", () => {
    expect(retryPlan({ attempt: 5, retries: 5, baseDelaySeconds: 600 })).toEqual({ retry: true, delaySeconds: 3600 });
  });
});
