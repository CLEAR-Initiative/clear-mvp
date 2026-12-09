import type { ContextualClass, ContextualLayerId } from "~/lib/contextual-layers";

export type ClassKey = `${ContextualClass}`;

export const RAMP_CLASSES = ["0", "1", "2", "3", "4"] as const satisfies readonly ClassKey[];

export type PeriodStyle = "months" | "survey";

export const CONTEXTUAL_STYLE: Record<
  ContextualLayerId,
  {
    ramp: string;
    format: { style: "percent" | "decimal"; minimumFractionDigits?: number; maximumFractionDigits: number };
    period: PeriodStyle;
  }
> = {
  "food-security": {
    ramp: "--choropleth-food-security",
    format: { style: "percent", maximumFractionDigits: 0 },
    period: "months",
  },
  poverty: {
    ramp: "--choropleth-poverty",
    format: { style: "decimal", minimumFractionDigits: 3, maximumFractionDigits: 3 },
    period: "survey",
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
