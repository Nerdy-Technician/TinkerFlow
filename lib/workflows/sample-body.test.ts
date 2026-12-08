import { describe, expect, it } from "vitest";
import { checkSampleBody, readSampleBody } from "./sample-body";

describe("readSampleBody", () => {
  it("reads JSON objects and arrays", () => {
    expect(readSampleBody('{"a":1}')).toEqual({ a: 1 });
    expect(readSampleBody("[1]")).toEqual([1]);
  });

  it("treats blank or invalid input as an empty body", () => {
    expect(readSampleBody("")).toEqual({});
    expect(readSampleBody("not json")).toEqual({});
    expect(readSampleBody(null)).toEqual({});
  });
});

describe("checkSampleBody", () => {
  it("flags input that isn't JSON", () => {
    expect(checkSampleBody('{"id": 1')).toBe("The sample input isn't valid JSON.");
    expect(checkSampleBody('"text"')).toBe("The sample input has to be a JSON object or array.");
    expect(checkSampleBody(" ")).toBeNull();
    expect(checkSampleBody('{"id": 1}')).toBeNull();
  });
});
