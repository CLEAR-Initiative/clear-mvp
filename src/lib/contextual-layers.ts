export type ContextualGroup = "food-security-poverty" | "displacement" | "operational";

export type ContextualBreaks = readonly [number, number, number, number];

export type ContextualClass = 0 | 1 | 2 | 3 | 4 | "zero" | "no-data";

export type ContextualLevel = 1 | 2;

export type ContextualPeriod =
  | { kind: "range"; start: string; end: string }
  | { kind: "round"; round: number; date: string };

export const periodKey = (p: ContextualPeriod) => (p.kind === "round" ? `round:${p.round}/${p.date}` : `${p.start}/${p.end}`);

export const periodEnd = (p: ContextualPeriod) => (p.kind === "round" ? p.date : p.end);

export interface ContextualLayerDefinition {
  type: string;
  group: ContextualGroup;
  breaks: ContextualBreaks;
  hasZero: boolean;
  sourceKey: string;
}

export const CONTEXTUAL_LAYERS = {
  "food-security": {
    type: "hapi_food_security",
    group: "food-security-poverty",
    breaks: [0.1, 0.2, 0.3, 0.5],
    hasZero: false,
    sourceKey: "ipc",
  },
  poverty: {
    type: "hapi_poverty_rate",
    group: "food-security-poverty",
    breaks: [0.05, 0.1, 0.2, 0.3],
    hasZero: false,
    sourceKey: "mpi",
  },
  presence: {
    type: "ocha_3w",
    group: "operational",
    breaks: [6, 11, 21, 41],
    hasZero: true,
    sourceKey: "ocha3w",
  },
  displacement: {
    type: "iom_dtm_displacement",
    group: "displacement",
    breaks: [1000, 10000, 50000, 100000],
    hasZero: true,
    sourceKey: "dtm",
  },
} as const satisfies Record<string, ContextualLayerDefinition>;

export type ContextualLayerId = keyof typeof CONTEXTUAL_LAYERS;

export const CONTEXTUAL_LAYER_IDS = Object.keys(CONTEXTUAL_LAYERS) as [ContextualLayerId, ...ContextualLayerId[]];

export function isContextualLayerId(id: string): id is ContextualLayerId {
  return Object.hasOwn(CONTEXTUAL_LAYERS, id);
}

export function classify(
  value: number | null | undefined,
  layer: Pick<ContextualLayerDefinition, "breaks" | "hasZero">,
): ContextualClass {
  if (value == null || !Number.isFinite(value)) return "no-data";
  if (value === 0 && layer.hasZero) return "zero";
  let cls = 0;
  for (const edge of layer.breaks) if (value >= edge) cls++;
  return cls as 0 | 1 | 2 | 3 | 4;
}
