import { periodEnd, periodKey, type ContextualLevel, type ContextualPeriod } from "~/lib/contextual-layers";
import { pickLevel, type UnitCounts } from "./level-rule";
import type { Reduced, ReducedValue } from "./reducers";

export interface ReducedRow extends Reduced {
  locationId: string;
  level: number;
  ancestorIds: readonly string[];
}

export interface UnitIndex {
  countsByCountry: ReadonlyMap<string, UnitCounts>;
  countryOf: ReadonlyMap<string, string>;
}

export type ValuesPlace = { kind: "global" } | { kind: "country"; id: string } | { kind: "state"; id: string };

export interface ContextualUnit extends ReducedValue {
  locationId: string;
}

export interface ContextualValues {
  level: ContextualLevel | null;
  units: ContextualUnit[];
  period: ContextualPeriod | null;
  periodMostAreas: boolean;
}

export const EMPTY_VALUES: ContextualValues = { level: null, units: [], period: null, periodMostAreas: false };

export function summarizePeriod(
  periods: readonly (ContextualPeriod | null)[],
): Pick<ContextualValues, "period" | "periodMostAreas"> {
  const tally = new Map<string, { period: ContextualPeriod; count: number }>();
  let total = 0;
  for (const period of periods) {
    if (!period) continue;
    total++;
    const key = periodKey(period);
    const entry = tally.get(key);
    if (entry) entry.count++;
    else tally.set(key, { period, count: 1 });
  }
  let best: { period: ContextualPeriod; count: number } | undefined;
  for (const entry of tally.values()) {
    if (!best || entry.count > best.count || (entry.count === best.count && periodEnd(entry.period) > periodEnd(best.period))) {
      best = entry;
    }
  }
  return best ? { period: best.period, periodMostAreas: best.count < total } : { period: null, periodMostAreas: false };
}

export function valuesForPlace(rows: readonly ReducedRow[], index: UnitIndex, place: ValuesPlace): ContextualValues {
  if (place.kind === "global") return EMPTY_VALUES;
  const countryId = place.kind === "country" ? place.id : index.countryOf.get(place.id);
  const counts = countryId ? index.countsByCountry.get(countryId) : undefined;
  if (!countryId || !counts) return EMPTY_VALUES;

  const countryRows = rows.filter((r) => index.countryOf.get(r.locationId) === countryId);
  const level = pickLevel(countryRows, counts);
  if (level == null) return EMPTY_VALUES;

  const units = countryRows
    .filter((r) => r.level === level)
    .filter((r) => place.kind === "country" || r.locationId === place.id || r.ancestorIds.includes(place.id))
    .map(({ locationId, value, extras, period }) => ({ locationId, value, extras, period }));

  return { level, units, ...summarizePeriod(units.filter((u) => u.value != null).map((u) => u.period)) };
}
