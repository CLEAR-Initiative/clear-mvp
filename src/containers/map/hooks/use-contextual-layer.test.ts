import { describe, expect, it } from "vitest";
import { withContextualLayer } from "./use-contextual-layer";

describe("withContextualLayer", () => {
  const alerts = { id: "alerts" as const, visibility: true, opacity: 1 };
  const health = { id: "health-facilities" as const, visibility: true, opacity: 1 };
  const ipc = { id: "food-security" as const, visibility: true, opacity: 0.4 };

  it("puts a new Area figure on top of the area band at opacity 1", () => {
    expect(withContextualLayer([alerts, health, ipc], "displacement", true)).toEqual([
      alerts,
      health,
      { id: "displacement", visibility: true, opacity: 1 },
      ipc,
    ]);
  });

  it("puts a new point layer on top of the point band", () => {
    expect(withContextualLayer([alerts, health, ipc], "education-facilities", true).map((layer) => layer.id)).toEqual([
      "alerts",
      "education-facilities",
      "health-facilities",
      "food-security",
    ]);
  });

  it("puts the first layer of a band where the band starts", () => {
    expect(withContextualLayer([alerts, ipc], "health-facilities", true).map((layer) => layer.id)).toEqual([
      "alerts",
      "health-facilities",
      "food-security",
    ]);
  });

  it("switching off removes only that layer", () => {
    expect(withContextualLayer([alerts, health, ipc], "health-facilities", false)).toEqual([alerts, ipc]);
  });
});
