import { describe, expect, it } from "vitest";
import { isSourceFailure } from "./source-error";

describe("isSourceFailure", () => {
  it("is true when the source itself fails, so the layer shows Retry", () => {
    expect(isSourceFailure({ sourceId: "health-facilities-source" }, "health-facilities-source")).toBe(true);
  });

  it("is false when one tile fails, so the other tiles stay usable", () => {
    expect(isSourceFailure({ sourceId: "health-facilities-source", tile: {} }, "health-facilities-source")).toBe(false);
  });

  it("is false for an error from another source", () => {
    expect(isSourceFailure({ sourceId: "education-facilities-source" }, "health-facilities-source")).toBe(false);
  });
});
