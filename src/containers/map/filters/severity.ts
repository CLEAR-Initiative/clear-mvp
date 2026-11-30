export const SEVERITY_LEVELS = ["critical", "high", "medium", "low"] as const;

export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export type SeveritySelection = "all" | SeverityLevel[];

export const DEFAULT_SEVERITY: SeverityLevel[] = ["critical", "high"];

const LEVEL_BOUNDS: Record<SeverityLevel, [number, number]> = {
  critical: [5, 5],
  high: [4, 4],
  medium: [3, 3],
  low: [1, 2],
};

function inOrder(levels: readonly string[]): SeverityLevel[] {
  return SEVERITY_LEVELS.filter((level) => levels.includes(level));
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function isDefault(severity: SeveritySelection): boolean {
  return severity !== "all" && sameList(severity, DEFAULT_SEVERITY);
}

export function severityParam(severity: SeveritySelection): string[] | null {
  if (severity === "all") return ["all"];
  return isDefault(severity) ? null : severity;
}

export function resolveSeverity(raw: string[] | null): { severity: SeveritySelection; changed: boolean } {
  let severity: SeveritySelection = DEFAULT_SEVERITY;
  if (raw?.includes("all")) severity = "all";
  else {
    const known = inOrder(raw ?? []);
    if (known.length > 0) severity = known;
  }
  const param = severityParam(severity);
  const changed = param === null || raw === null ? param !== raw : !sameList(param, raw);
  return { severity, changed };
}

export function severityRange(severity: SeveritySelection): { severityMin?: number; severityMax?: number } {
  if (severity === "all") return {};
  const bounds = severity.map((level) => LEVEL_BOUNDS[level]);
  return {
    severityMin: Math.min(...bounds.map(([min]) => min)),
    severityMax: Math.max(...bounds.map(([, max]) => max)),
  };
}

export function toggleSeverity(severity: SeveritySelection, level: SeverityLevel): SeveritySelection {
  if (severity === "all") return [level];
  const next = inOrder(severity.includes(level) ? severity.filter((l) => l !== level) : [...severity, level]);
  return next.length === 0 || next.length === SEVERITY_LEVELS.length ? "all" : next;
}
