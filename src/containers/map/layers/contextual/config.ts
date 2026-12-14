import type { ContextualClass, ContextualLayerId } from "~/lib/contextual-layers";

export type ClassKey = `${ContextualClass}`;

export const RAMP_CLASSES = ["0", "1", "2", "3", "4"] as const satisfies readonly ClassKey[];

export type PeriodStyle = "months" | "survey" | "asOf" | "round";

export type LabelStyle = "threshold" | "count";

type NumberStyle = {
  style: "percent" | "decimal";
  notation?: "compact";
  minimumFractionDigits?: number;
  maximumFractionDigits: number;
};

export const CONTEXTUAL_STYLE: Record<
  ContextualLayerId,
  {
    ramp: string;
    format: NumberStyle;
    legendFormat?: NumberStyle;
    period: PeriodStyle;
    labels: LabelStyle;
  }
> = {
  "food-security": {
    ramp: "--choropleth-food-security",
    format: { style: "percent", maximumFractionDigits: 0 },
    period: "months",
    labels: "threshold",
  },
  poverty: {
    ramp: "--choropleth-poverty",
    format: { style: "decimal", minimumFractionDigits: 3, maximumFractionDigits: 3 },
    legendFormat: { style: "decimal", maximumFractionDigits: 2 },
    period: "survey",
    labels: "threshold",
  },
  presence: {
    ramp: "--choropleth-presence",
    format: { style: "decimal", maximumFractionDigits: 0 },
    period: "asOf",
    labels: "count",
  },
  displacement: {
    ramp: "--choropleth-displacement",
    format: { style: "decimal", maximumFractionDigits: 0 },
    legendFormat: { style: "decimal", notation: "compact", maximumFractionDigits: 0 },
    period: "round",
    labels: "threshold",
  },
};

function classTokens(ramp: string): Record<ClassKey, string> {
  return {
    "0": `${ramp}-1`,
    "1": `${ramp}-2`,
    "2": `${ramp}-3`,
    "3": `${ramp}-4`,
    "4": `${ramp}-5`,
    zero: "--choropleth-zero",
    "no-data": "--choropleth-no-data",
  };
}

export const CLASS_TOKENS = Object.fromEntries(
  Object.entries(CONTEXTUAL_STYLE).map(([id, { ramp }]) => [id, classTokens(ramp)]),
) as Record<ContextualLayerId, Record<ClassKey, string>>;

export const HOVER_TOKENS = { outline: "--map-selection" } as const;
