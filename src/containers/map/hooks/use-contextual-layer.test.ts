import { describe, expect, it } from "vitest";
import { withContextualLayer, withPointLayer } from "./use-contextual-layer";

describe("withContextualLayer", () => {
  const layers = [
    { id: "food-security" as const, visibility: false, opacity: 0.4 },
    { id: "alerts" as const, visibility: true, opacity: 1 },
  ];

  it("puts the contextual layer last and keeps its opacity", () => {
    expect(withContextualLayer(layers, "food-security")).toEqual([
      { id: "alerts", visibility: true, opacity: 1 },
      { id: "food-security", visibility: true, opacity: 0.4 },
    ]);
  });

  it("removes the contextual layer and leaves the detection layer", () => {
    expect(withContextualLayer(layers, null)).toEqual([{ id: "alerts", visibility: true, opacity: 1 }]);
  });
});

describe("Area figure and facility layers together", () => {
  const facility = { id: "health-facilities" as const, visibility: true, opacity: 1 };
  const area = { id: "food-security" as const, visibility: true, opacity: 1 };

  it("keeps a facility layer when the Area figure changes", () => {
    expect(withContextualLayer([facility, area], "poverty").map((layer) => layer.id)).toEqual([
      "health-facilities",
      "poverty",
    ]);
  });

  it("keeps the Area figure when a facility layer turns on or off", () => {
    expect(withPointLayer([area], "health-facilities", true).map((layer) => layer.id)).toEqual([
      "health-facilities",
      "food-security",
    ]);
    expect(withPointLayer([facility, area], "health-facilities", false).map((layer) => layer.id)).toEqual([
      "food-security",
    ]);
  });
});
