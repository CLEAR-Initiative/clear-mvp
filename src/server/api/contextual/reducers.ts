import type { ContextualLayerId, ContextualPeriod } from "~/lib/contextual-layers";

export interface ContextualSector {
  name: string;
  orgCount: number;
}

export type ContextualExtras = Record<string, number | string | null | ContextualSector[]>;

export interface ReducedValue {
  value: number | null;
  extras: ContextualExtras;
  period: ContextualPeriod | null;
}

export interface ContextualRound {
  round: number;
  date: string;
  value: number | null;
}

export interface Reduced extends ReducedValue {
  rounds?: readonly ContextualRound[];
}

type Reducer = (data: unknown) => Reduced;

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

function reducePresence(data: unknown): ReducedValue {
  const blob = asRecord(data);
  if (!blob) return NO_VALUE;
  const sectors = (Array.isArray(blob.sectors) ? blob.sectors.map(asRecord) : [])
    .map((s) => ({ name: typeof s?.name === "string" ? s.name : null, orgCount: asNumber(s?.org_count) }))
    .filter((s): s is ContextualSector => s.name != null && s.orgCount != null && s.orgCount > 0)
    .sort((a, b) => b.orgCount - a.orgCount);
  const asOf = typeof blob.as_of === "string" ? blob.as_of.slice(0, 10) : null;
  return {
    value: asNumber(blob.total_org_count),
    extras: { sectors },
    period: asOf ? { kind: "range", start: asOf, end: asOf } : null,
  };
}

export const roundKey = ({ round, date }: Pick<ContextualRound, "round" | "date">) => `${round}/${date}`;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;

function dtmRound(data: unknown): ContextualRound | null {
  const blob = asRecord(data);
  const round = asNumber(blob?.round_number);
  const date = typeof blob?.reporting_date === "string" ? ISO_DAY.exec(blob.reporting_date)?.[0] : null;
  if (round == null || !date) return null;
  return { round, date, value: asNumber(blob?.population_displaced) };
}

function reduceDisplacement(data: unknown): Reduced {
  const blob = asRecord(data);
  if (!blob) return NO_VALUE;
  const byRound = new Map<string, ContextualRound>();
  for (const candidate of [blob, ...(Array.isArray(blob.recent_rounds) ? blob.recent_rounds : [])]) {
    const round = dtmRound(candidate);
    const key = round && roundKey(round);
    if (round && key && !byRound.has(key)) byRound.set(key, round);
  }
  const rounds = [...byRound.values()].sort((a, b) => b.date.localeCompare(a.date) || b.round - a.round);
  const latest = rounds[0];
  return {
    value: latest?.value ?? null,
    extras: {},
    period: latest ? { kind: "round", round: latest.round, date: latest.date } : null,
    rounds,
  };
}

export const REDUCERS: Record<ContextualLayerId, Reducer> = {
  "food-security": reduceFoodSecurity,
  poverty: reducePoverty,
  presence: reducePresence,
  displacement: reduceDisplacement,
};
