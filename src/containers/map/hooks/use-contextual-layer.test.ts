import { describe, expect, it } from "vitest";
import { withContextualLayer } from "./use-contextual-layer";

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
