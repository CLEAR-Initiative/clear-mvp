import { describe, expect, it } from "vitest";
import { BOUNDARIES_BOTTOM_ID, POINTS_TOP_ID, markerId, moveWithinBand, slotBeforeIds, sortByBand } from "./order";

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

describe("sortByBand", () => {
  it("puts detection, then point, then area, keeping order inside a band", () => {
    const ids = ["poverty", "alerts", "education-facilities", "food-security", "health-facilities"];
    expect(sortByBand(ids.map((id) => ({ id }))).map((layer) => layer.id)).toEqual([
      "alerts",
      "education-facilities",
      "health-facilities",
      "poverty",
      "food-security",
    ]);
  });

  it("sorts where Array.prototype.toSorted does not exist", () => {
    const { toSorted } = Array.prototype;
    Reflect.deleteProperty(Array.prototype, "toSorted");
    try {
      expect(sortByBand([{ id: "poverty" }, { id: "alerts" }]).map((layer) => layer.id)).toEqual(["alerts", "poverty"]);
    } finally {
      Object.defineProperty(Array.prototype, "toSorted", { value: toSorted, writable: true, configurable: true });
    }
  });
});

describe("moveWithinBand", () => {
  const stack = ["alerts", "health-facilities", "displacement", "food-security", "poverty"].map((id) => ({ id }));

  it("moves an Area figure without touching other bands", () => {
    expect(moveWithinBand(stack, "area", 2, 0).map((layer) => layer.id)).toEqual([
      "alerts",
      "health-facilities",
      "poverty",
      "displacement",
      "food-security",
    ]);
  });

  it("returns the same array for a no-op or out-of-range move", () => {
    expect(moveWithinBand(stack, "area", 1, 1)).toBe(stack);
    expect(moveWithinBand(stack, "area", 0, 5)).toBe(stack);
  });
});
