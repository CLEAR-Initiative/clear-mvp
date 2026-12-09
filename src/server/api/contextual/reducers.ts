import type { ContextualLayerId, ContextualPeriod } from "~/lib/contextual-layers";

export type ContextualExtras = Record<string, number | string | null>;

export interface ReducedValue {
  value: number | null;
  extras: ContextualExtras;
  period: ContextualPeriod | null;
}

type Reducer = (data: unknown) => ReducedValue;

const NO_VALUE: ReducedValue = { value: null, extras: {}, period: null };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function hapiPeriod(blob: Record<string, unknown>): ContextualPeriod | null {
  const start = blob.reference_period_start;
  const end = blob.reference_period_end;
  if (typeof start !== "string" || typeof end !== "string") return null;
  return { kind: "range", start: start.slice(0, 10), end: end.slice(0, 10) };
}

function reduceFoodSecurity(data: unknown): ReducedValue {
  const blob = asRecord(data);
  if (!blob) return NO_VALUE;
  const records = Array.isArray(blob.records) ? blob.records.map(asRecord) : [];
  const record = records.find((r) => r?.ipc_phase === "3+" && r.ipc_type === "current");
  return {
    value: asNumber(record?.population_fraction_in_phase),
    extras: { populationInPhase: asNumber(record?.population_in_phase) },
    period: hapiPeriod(blob),
  };
}

function reducePoverty(data: unknown): ReducedValue {
  const blob = asRecord(data);
  if (!blob) return NO_VALUE;
  const records = Array.isArray(blob.records) ? blob.records.map(asRecord) : [];
  const record = records.find((r) => asNumber(r?.mpi) != null);
  return {
    value: asNumber(record?.mpi),
    extras: {
      headcountRatio: asNumber(record?.headcount_ratio),
      inSeverePoverty: asNumber(record?.in_severe_poverty),
    },
    period: hapiPeriod(blob),
  };
}

export const REDUCERS: Record<ContextualLayerId, Reducer> = {
  "food-security": reduceFoodSecurity,
  poverty: reducePoverty,
};
