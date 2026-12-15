import { describe, expect, it } from "vitest";
import type { ContextualRound } from "./reducers";
import { keepCountryRound } from "./rounds";
import type { ReducedRow } from "./values";

const row = (locationId: string, level: number, rounds: ContextualRound[]): ReducedRow => ({
  locationId,
  level,
  ancestorIds: [],
  value: rounds[0]?.value ?? null,
  extras: {},
  period: null,
  rounds,
});
const r = (round: number, value: number | null, date = "2024-04-15"): ContextualRound => ({ round, date, value });

const countryOf = new Map(["d1", "d2", "d3", "s1", "s2"].map((id) => [id, "sdn"]));
const byId = (rows: ReducedRow[]) => Object.fromEntries(rows.map((x) => [x.locationId, x]));

describe("keepCountryRound", () => {
  it("draws every unit at the round most units have, and No data where a unit lacks it", () => {
    const rows = keepCountryRound(
      [row("d1", 2, [r(47, 900), r(46, 500)]), row("d2", 2, [r(46, 700)]), row("d3", 2, [r(18, 300)])],
      countryOf,
    );
    const out = byId(rows);
    expect(out.d1).toMatchObject({ value: 500, period: { kind: "round", round: 46 } });
    expect(out.d2).toMatchObject({ value: 700, period: { kind: "round", round: 46 } });
    expect(out.d3).toMatchObject({ value: null, period: null });
  });

  it("picks the round per level, and the later round on a tie", () => {
    const rows = keepCountryRound(
      [row("d1", 2, [r(46, 1)]), row("d2", 2, [r(46, 2)]), row("s1", 1, [r(30, 3)]), row("s2", 1, [r(31, 4)])],
      countryOf,
    );
    const out = byId(rows);
    expect(out.d1?.period).toMatchObject({ round: 46 });
    expect(out.s1).toMatchObject({ value: null });
    expect(out.s2).toMatchObject({ value: 4, period: { round: 31 } });
  });

  it("treats one round number with different dates as different surveys", () => {
    const rows = keepCountryRound(
      [row("d1", 2, [r(39, 100, "2024-02-15")]), row("d2", 2, [r(39, 200, "2024-02-15")]), row("d3", 2, [r(39, 300, "2015-05-30")])],
      countryOf,
    );
    const out = byId(rows);
    expect(out.d1).toMatchObject({ value: 100, period: { round: 39, date: "2024-02-15" } });
    expect(out.d3).toMatchObject({ value: null, period: null });
  });
});
