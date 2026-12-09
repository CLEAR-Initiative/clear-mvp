import { describe, expect, it } from "vitest";
import { boundariesBeforeId, markerId, slotBeforeIds } from "./order";

describe("slotBeforeIds", () => {
  it("puts the first layer under the label anchor and each next layer under the previous layer's marker", () => {
    expect(slotBeforeIds(["a", "b", "c"], "road-label")).toEqual(["road-label", markerId("a"), markerId("b")]);
  });
});

describe("boundariesBeforeId", () => {
  it("draws the boundary lines above a contextual fill and under the detection layer", () => {
    expect(boundariesBeforeId(["alerts", "food-security"], "road-label")).toBe(markerId("alerts"));
    expect(boundariesBeforeId(["food-security"], "road-label")).toBe("road-label");
  });
});
