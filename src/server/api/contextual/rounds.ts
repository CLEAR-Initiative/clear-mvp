import { roundKey, type ContextualRound } from "./reducers";
import type { ReducedRow } from "./values";

const isLater = (a: ContextualRound, b: ContextualRound) => a.date > b.date || (a.date === b.date && a.round > b.round);

function pickRound(rows: readonly ReducedRow[]): string | null {
  const coverage = new Map<string, { round: ContextualRound; count: number }>();
  for (const row of rows) {
    for (const round of row.rounds ?? []) {
      if (round.value == null) continue;
      const key = roundKey(round);
      const entry = coverage.get(key);
      if (entry) entry.count++;
      else coverage.set(key, { round, count: 1 });
    }
  }
  let best: { key: string; round: ContextualRound; count: number } | null = null;
  for (const [key, { round, count }] of coverage) {
    if (!best || count > best.count || (count === best.count && isLater(round, best.round))) best = { key, round, count };
  }
  return best?.key ?? null;
}

function atRound(row: ReducedRow, key: string | null): ReducedRow {
  const { rounds, ...rest } = row;
  const match = rounds?.find((r) => roundKey(r) === key);
  return {
    ...rest,
    value: match?.value ?? null,
    period: match ? { kind: "round", round: match.round, date: match.date } : null,
  };
}

export function keepCountryRound(rows: readonly ReducedRow[], countryOf: ReadonlyMap<string, string>): ReducedRow[] {
  const groups = new Map<string, ReducedRow[]>();
  for (const row of rows) {
    const countryId = countryOf.get(row.locationId);
    if (!countryId) continue;
    const key = `${countryId}:${row.level}`;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const roundOf = new Map<string, string | null>();
  for (const [key, group] of groups) roundOf.set(key, pickRound(group));

  return rows.map((row) => {
    const countryId = countryOf.get(row.locationId);
    const key = `${countryId}:${row.level}`;
    return roundOf.has(key) ? atRound(row, roundOf.get(key)!) : row;
  });
}
