import { describe, expect, it } from "vitest";
import { BOUNDARIES_BOTTOM_ID, markerId, slotBeforeIds } from "./order";

describe("slotBeforeIds", () => {
  it("puts the first layer under the label anchor and each next layer under the previous layer's marker", () => {
    expect(slotBeforeIds(["alerts", "events", "signals"], "road-label")).toEqual([
      "road-label",
      markerId("alerts"),
      markerId("events"),
    ]);
  });

  it("puts a contextual layer under the boundary lines, whatever is above it", () => {
    expect(slotBeforeIds(["alerts", "food-security"], "road-label")).toEqual(["road-label", BOUNDARIES_BOTTOM_ID]);
    expect(slotBeforeIds(["food-security"], "road-label")).toEqual([BOUNDARIES_BOTTOM_ID]);
  });
});
