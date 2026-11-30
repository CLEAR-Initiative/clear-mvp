import { describe, expect, it } from "vitest";
import { DEFAULT_SEVERITY, resolveSeverity, severityRange } from "./severity";

describe("severityRange", () => {
  it("sends the span of the picked levels, and no bounds for all", () => {
    expect(severityRange(DEFAULT_SEVERITY)).toEqual({ severityMin: 4, severityMax: 5 });
    expect(severityRange(["critical", "low"])).toEqual({ severityMin: 1, severityMax: 5 });
    expect(severityRange(["low"])).toEqual({ severityMin: 1, severityMax: 2 });
    expect(severityRange("all")).toEqual({});
  });
});

describe("resolveSeverity", () => {
  it("falls back to the default when the URL holds no known level", () => {
    expect(resolveSeverity(null)).toEqual({ severity: DEFAULT_SEVERITY, changed: false });
    expect(resolveSeverity(["extreme"])).toEqual({ severity: DEFAULT_SEVERITY, changed: true });
    expect(resolveSeverity(["critical", "high"])).toEqual({ severity: DEFAULT_SEVERITY, changed: true });
    expect(resolveSeverity(["all", "high"])).toEqual({ severity: "all", changed: true });
    expect(resolveSeverity(["low", "high", "low"])).toEqual({ severity: ["high", "low"], changed: true });
  });
});
