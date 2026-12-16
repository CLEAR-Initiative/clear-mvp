import { describe, expect, it } from "vitest";
import { inspectedRows } from "./inspection";

describe("inspectedRows", () => {
  it("follows legend order and drops layers with no unit under the pointer", () => {
    const units = { displacement: { locationId: "d1", name: "Kassala" }, poverty: { locationId: "p1", name: "Kassala" } };
    expect(inspectedRows(["alerts", "poverty", "food-security", "displacement"], units)).toEqual(["poverty", "displacement"]);
  });
});
