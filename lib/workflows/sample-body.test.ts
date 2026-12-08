import { describe, expect, it } from "vitest";
import { readSampleBody } from "./sample-body";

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
