import { describe, expect, it } from "vitest";
import { addMyRun, readMyRuns } from "./my-runs";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";

describe("my runs cookie", () => {
  it("keeps the newest first without duplicates", () => {
    expect(readMyRuns(addMyRun(addMyRun(addMyRun(undefined, a), b), a))).toEqual([a, b]);
  });

  it("drops anything that is not a run ID", () => {
    expect(readMyRuns(`${a},'; drop table runs,,${b}`)).toEqual([a, b]);
  });

  it("keeps at most twenty", () => {
    let value: string | undefined;
    for (let index = 0; index < 25; index += 1) value = addMyRun(value, `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`);
    expect(readMyRuns(value)).toHaveLength(20);
  });
});
