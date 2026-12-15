export type ContextualGroup = "food-security-poverty" | "displacement" | "operational" | "facilities";

export type ContextualBreaks = readonly [number, number, number, number];

export type ContextualClass = 0 | 1 | 2 | 3 | 4 | "zero" | "no-data";

export type ContextualLevel = 1 | 2;

export type ContextualPeriod =
  | { kind: "range"; start: string; end: string }
  | { kind: "round"; round: number; date: string };

export const periodKey = (p: ContextualPeriod) => (p.kind === "round" ? `round:${p.round}/${p.date}` : `${p.start}/${p.end}`);

export const periodEnd = (p: ContextualPeriod) => (p.kind === "round" ? p.date : p.end);

export interface AreaFigureDefinition {
  kind: "area";
  type: string;
  group: ContextualGroup;
  breaks: ContextualBreaks;
  hasZero: boolean;
  sourceKey: string;
}

export interface PointLayerDefinition {
  kind: "point";
  group: ContextualGroup;
  tileset: string;
  sourceLayer: string;
  colorToken: string;
}

export type ContextualLayerDefinition = AreaFigureDefinition | PointLayerDefinition;

export const CONTEXTUAL_LAYERS = {
  "food-security": {
    kind: "area",
    type: "hapi_food_security",
    group: "food-security-poverty",
    breaks: [0.1, 0.2, 0.3, 0.5],
    hasZero: false,
    sourceKey: "ipc",
  },
  poverty: {
    kind: "area",
    type: "hapi_poverty_rate",
    group: "food-security-poverty",
    breaks: [0.05, 0.1, 0.2, 0.3],
    hasZero: false,
    sourceKey: "mpi",
  },
  presence: {
    kind: "area",
    type: "ocha_3w",
    group: "operational",
    breaks: [6, 11, 21, 41],
    hasZero: true,
    sourceKey: "ocha3w",
  },
  displacement: {
    kind: "area",
    type: "iom_dtm_displacement",
    group: "displacement",
    breaks: [1000, 10000, 50000, 100000],
    hasZero: true,
    sourceKey: "dtm",
  },
  "health-facilities": {
    kind: "point",
    group: "facilities",
    tileset: "nrc-syntrofi.yodhhe",
    sourceLayer: "health_facilities_points",
    colorToken: "--map-facility-health",
  },
  "education-facilities": {
    kind: "point",
    group: "facilities",
    tileset: "nrc-syntrofi.uws66j",
    sourceLayer: "education_facilities_points",
    colorToken: "--map-facility-education",
  },
} as const satisfies Record<string, ContextualLayerDefinition>;

export type ContextualLayerId = keyof typeof CONTEXTUAL_LAYERS;

export const CONTEXTUAL_LAYER_IDS = Object.keys(CONTEXTUAL_LAYERS) as [ContextualLayerId, ...ContextualLayerId[]];

type IdsOfKind<K extends ContextualLayerDefinition["kind"]> = {
  [I in ContextualLayerId]: (typeof CONTEXTUAL_LAYERS)[I]["kind"] extends K ? I : never;
}[ContextualLayerId];

export type AreaFigureId = IdsOfKind<"area">;

export type PointLayerId = IdsOfKind<"point">;

export function isContextualLayerId(id: string): id is ContextualLayerId {
  return Object.hasOwn(CONTEXTUAL_LAYERS, id);
}

export function isAreaFigureId(id: string): id is AreaFigureId {
  return isContextualLayerId(id) && CONTEXTUAL_LAYERS[id].kind === "area";
}

export function isPointLayerId(id: string): id is PointLayerId {
  return isContextualLayerId(id) && CONTEXTUAL_LAYERS[id].kind === "point";
}

export const AREA_FIGURE_IDS = CONTEXTUAL_LAYER_IDS.filter(isAreaFigureId) as [AreaFigureId, ...AreaFigureId[]];

export const POINT_LAYER_IDS = CONTEXTUAL_LAYER_IDS.filter(isPointLayerId);

export function classify(
  value: number | null | undefined,
  layer: Pick<AreaFigureDefinition, "breaks" | "hasZero">,
): ContextualClass {
  if (value == null || !Number.isFinite(value)) return "no-data";
  if (value === 0 && layer.hasZero) return "zero";
  let cls = 0;
  for (const edge of layer.breaks) if (value >= edge) cls++;
  return cls as 0 | 1 | 2 | 3 | 4;
}
