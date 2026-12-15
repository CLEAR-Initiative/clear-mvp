import { describe, expect, it } from "vitest";
import { BOUNDARIES_BOTTOM_ID, POINTS_TOP_ID, markerId, slotBeforeIds } from "./order";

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

  it("puts facility layers above the boundary lines and below detections, wherever they are listed", () => {
    expect(
      slotBeforeIds(["food-security", "health-facilities", "alerts", "education-facilities", "events"], "road-label"),
    ).toEqual([
      BOUNDARIES_BOTTOM_ID,
      POINTS_TOP_ID,
      "road-label",
      markerId("health-facilities"),
      markerId("alerts"),
    ]);
  });
});
