import { describe, expect, it } from "vitest";
import { CONTEXTUAL_LAYERS, classify } from "./contextual-layers";

const ipc = CONTEXTUAL_LAYERS["food-security"];
const withZero = { breaks: [6, 11, 21, 41] as const, hasZero: true };

describe("classify", () => {
  it("puts a value on a break in the class above it", () => {
    expect([0.1, 0.2, 0.3, 0.5].map((v) => classify(v, ipc))).toEqual([1, 2, 3, 4]);
  });

  it("puts values below the first break in class 0 and above the range in class 4", () => {
    expect(classify(0.0999, ipc)).toBe(0);
    expect(classify(1, ipc)).toBe(4);
  });

  it("shows a missing value as No data, never as Zero", () => {
    expect(classify(null, withZero)).toBe("no-data");
    expect(classify(undefined, withZero)).toBe("no-data");
  });

  it("shows a reported 0 as Zero only on a layer that has Zero", () => {
    expect(classify(0, withZero)).toBe("zero");
    expect(classify(0, ipc)).toBe(0);
  });
});
