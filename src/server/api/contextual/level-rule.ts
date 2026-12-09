import type { ContextualLevel } from "~/lib/contextual-layers";

export const LEVEL_COVERAGE = 0.5;

export type UnitCounts = Record<ContextualLevel, number>;

export function pickLevel(
  rows: readonly { locationId: string; level: number; value: number | null }[],
  counts: UnitCounts,
): ContextualLevel | null {
  for (const level of [2, 1] as const) {
    const total = counts[level];
    if (total === 0) continue;
    const covered = new Set(rows.filter((r) => r.level === level && r.value != null).map((r) => r.locationId));
    if (covered.size / total >= LEVEL_COVERAGE) return level;
  }
  return null;
}
