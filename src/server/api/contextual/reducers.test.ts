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
