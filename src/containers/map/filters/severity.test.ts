import { describe, expect, it } from "vitest";
import { DEFAULT_SEVERITY, resolveSeverity, severityQuery } from "./severity";

describe("severityQuery", () => {
  it("sends the picked scores, unknown as its own flag, and nothing for all", () => {
    expect(severityQuery(DEFAULT_SEVERITY)).toEqual({ severities: [5, 4], includeUnknownSeverity: false });
    expect(severityQuery(["critical", "low", "unknown"])).toEqual({ severities: [5, 1, 2], includeUnknownSeverity: true });
    expect(severityQuery(["unknown"])).toEqual({ severityMax: 0, includeUnknownSeverity: true });
    expect(severityQuery("all")).toEqual({});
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
