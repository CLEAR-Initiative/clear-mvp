import { describe, expect, it } from "vitest";
import { toMapboxColor } from "./use-theme-color";

describe("toMapboxColor", () => {
  it("turns minified hex with alpha into rgba", () => {
    expect(toMapboxColor("#0000")).toBe("rgba(0, 0, 0, 0)");
    expect(toMapboxColor("#ff000080")).toBe("rgba(255, 0, 0, 0.502)");
  });

  it("keeps colours Mapbox already parses", () => {
    expect(toMapboxColor("#fff")).toBe("#fff");
    expect(toMapboxColor("#6b6b6b")).toBe("#6b6b6b");
    expect(toMapboxColor("rgba(0, 0, 0, 0)")).toBe("rgba(0, 0, 0, 0)");
  });
});
