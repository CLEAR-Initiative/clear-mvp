import { describe, expect, it } from "vitest";
import { REDUCERS } from "./reducers";

describe("food-security reducer", () => {
  const reduce = REDUCERS["food-security"];
  const record = (ipc_phase: string, ipc_type: string, fraction: number, count: number) => ({
    ipc_phase,
    ipc_type,
    population_fraction_in_phase: fraction,
    population_in_phase: count,
  });
  const blob = (records: unknown[]) => ({
    records,
    reference_period_start: "2026-02-01T00:00:00",
    reference_period_end: "2026-05-31T23:59:59",
    admin_level: 2,
  });

  it("takes the current phase 3+ record, not a projection or phase 3", () => {
    const result = reduce(
      blob([
        record("3", "current", 0.2, 200),
        record("3+", "first projection", 0.6, 600),
        record("3+", "current", 0.35, 350),
        record("all", "current", 1, 1000),
      ]),
    );
    expect(result).toEqual({
      value: 0.35,
      extras: { populationInPhase: 350 },
      period: { kind: "range", start: "2026-02-01", end: "2026-05-31" },
    });
  });

  it("is No data when the row has no current phase 3+ record", () => {
    expect(reduce(blob([record("3+", "first projection", 0.6, 600)])).value).toBeNull();
    expect(reduce(null).value).toBeNull();
  });
});

describe("poverty reducer", () => {
  const reduce = REDUCERS.poverty;
  const blob = (records: unknown[]) => ({
    records,
    reference_period_start: "2022-01-01T00:00:00",
    reference_period_end: "2023-12-31T23:59:59",
    admin_level: 1,
  });

  it("takes mpi as the value and the headcount and severe poverty shares as extras", () => {
    const result = reduce(
      blob([{ mpi: 0.272, headcount_ratio: 55.9, intensity_of_deprivation: 48.6, in_severe_poverty: 24.9 }]),
    );
    expect(result).toEqual({
      value: 0.272,
      extras: { headcountRatio: 55.9, inSeverePoverty: 24.9 },
      period: { kind: "range", start: "2022-01-01", end: "2023-12-31" },
    });
  });

  it("is No data when the record has no mpi", () => {
    expect(reduce(blob([{ headcount_ratio: 55.9 }])).value).toBeNull();
    expect(reduce(blob([])).value).toBeNull();
  });
});

describe("presence reducer", () => {
  const reduce = REDUCERS.presence;
  const sector = (name: string, org_count: number) => ({ code: name.toLowerCase(), name, org_count });

  it("takes total_org_count as the value, sectors with organisations by count, and as_of as the period", () => {
    const result = reduce({
      as_of: "2026-07-31",
      total_org_count: 30,
      sectors: [
        sector("Shelter", 3),
        sector("Health", 12),
        sector("WASH", 8),
        sector("Education", 0),
        sector("Protection", 5),
        sector("Food Security", 10),
        sector("Nutrition", 4),
        sector("Logistics", 1),
      ],
    });
    expect(result).toEqual({
      value: 30,
      extras: {
        sectors: [
          { name: "Health", orgCount: 12 },
          { name: "Food Security", orgCount: 10 },
          { name: "WASH", orgCount: 8 },
          { name: "Protection", orgCount: 5 },
          { name: "Nutrition", orgCount: 4 },
          { name: "Shelter", orgCount: 3 },
          { name: "Logistics", orgCount: 1 },
        ],
      },
      period: { kind: "range", start: "2026-07-31", end: "2026-07-31" },
    });
  });

  it("keeps an explicit 0 as the value, so it draws as Zero and not No data", () => {
    expect(reduce({ as_of: "2026-07-31", total_org_count: 0, sectors: [] }).value).toBe(0);
  });
});

describe("displacement reducer", () => {
  const reduce = REDUCERS.displacement;

  it("takes the newest round as value and period", () => {
    const result = reduce({
      round_number: 46,
      reporting_date: "2024-04-15T00:00:00Z",
      population_displaced: 0,
      recent_rounds: [
        { round_number: 47, reporting_date: "2024-06-30T00:00:00Z", population_displaced: 9000 },
        { round_number: 46, reporting_date: "2024-04-15T00:00:00Z", population_displaced: 0 },
      ],
    });
    expect(result).toEqual({ value: 9000, extras: {}, period: { kind: "round", round: 47, date: "2024-06-30" } });
  });

  it("falls back past a newest round with no figure", () => {
    const result = reduce({
      round_number: 48,
      reporting_date: "2024-09-30T00:00:00Z",
      population_displaced: null,
      recent_rounds: [{ round_number: 47, reporting_date: "2024-06-30T00:00:00Z", population_displaced: 9000 }],
    });
    expect(result.value).toBe(9000);
    expect(result.period).toEqual({ kind: "round", round: 47, date: "2024-06-30" });
  });

  it("drops a round whose reporting date is not an ISO date", () => {
    const result = reduce({
      round_number: 47,
      reporting_date: "30/06/2024",
      population_displaced: 9000,
      recent_rounds: [{ round_number: 46, reporting_date: "2024-04-15T00:00:00Z", population_displaced: 700 }],
    });
    expect(result.value).toBe(700);
  });

  it("orders two surveys that share a round number by date", () => {
    const result = reduce({
      round_number: 3,
      reporting_date: "2017-12-31T00:00:00Z",
      population_displaced: 500,
      recent_rounds: [{ round_number: 3, reporting_date: "2026-01-31T00:00:00Z", population_displaced: 800 }],
    });
    expect(result.period).toEqual({ kind: "round", round: 3, date: "2026-01-31" });
  });
});
