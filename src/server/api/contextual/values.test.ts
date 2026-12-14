import { describe, expect, it } from "vitest";
import type { ContextualPeriod } from "~/lib/contextual-layers";
import { summarizePeriod, valuesForPlace, type ReducedRow } from "./values";

const current: ContextualPeriod = { kind: "range", start: "2026-02-01", end: "2026-05-31" };
const older: ContextualPeriod = { kind: "range", start: "2024-04-01", end: "2025-05-31" };

const row = (locationId: string, stateId: string, value: number | null, period: ContextualPeriod): ReducedRow => ({
  locationId,
  level: 2,
  ancestorIds: ["sd", stateId],
  value,
  extras: {},
  period,
});

const rows = [
  row("d1", "s1", 0.3, current),
  row("d2", "s1", 0.4, current),
  row("d3", "s2", null, older),
  row("d4", "s2", null, older),
];

const index = {
  countsByCountry: new Map([["sd", { 1: 2, 2: 4 }]]),
  countryOf: new Map(["sd", "s1", "s2", "d1", "d2", "d3", "d4"].map((id) => [id, "sd"])),
};

describe("valuesForPlace legend period", () => {
  it("ignores units with no value", () => {
    expect(valuesForPlace(rows, index, { kind: "country", id: "sd" })).toMatchObject({
      level: 2,
      period: current,
      periodMostAreas: false,
    });
    expect(valuesForPlace(rows, index, { kind: "state", id: "s2" })).toMatchObject({
      level: 2,
      period: null,
      periodMostAreas: false,
    });
  });
});

describe("summarizePeriod with DTM rounds", () => {
  it("tells rounds apart, so mixed rounds read as most areas", () => {
    const r46: ContextualPeriod = { kind: "round", round: 46, date: "2024-04-15" };
    const r47: ContextualPeriod = { kind: "round", round: 47, date: "2024-06-30" };
    expect(summarizePeriod([r46, r46, r47])).toEqual({ period: r46, periodMostAreas: true });
  });
});
