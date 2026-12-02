import { createLoader, createSerializer, parseAsString, type inferParserType } from "nuqs";
import { layersParser } from "../hooks/use-active-layers";
import { basemapParser } from "../hooks/use-basemap";
import { filterParams } from "../hooks/use-map-filters";
import { mapSettingsParsers } from "../hooks/use-map-settings";
import { viewParsers } from "../hooks/use-map-view";
import { timeframeParser } from "../hooks/use-timeframe";
import { resolveSeverity } from "../filters/severity";
import { GLOBAL_PARAM } from "../place/model";

export const savedViewParsers = {
  ...viewParsers,
  basemap: basemapParser,
  layers: layersParser,
  time: timeframeParser,
  ...filterParams,
  ...mapSettingsParsers,
  place: parseAsString.withDefault(GLOBAL_PARAM),
};

export type SavedViewState = inferParserType<typeof savedViewParsers>;

const serialize = createSerializer(savedViewParsers, { clearOnDefault: false });
const load = createLoader(savedViewParsers);

export function canonicalQuery(state: SavedViewState): string {
  const { severity } = resolveSeverity(state.severity);
  const explicit = {
    ...state,
    crisisType: [...state.crisisType].sort(),
    severity: severity === "all" ? ["all"] : severity,
  };
  const query = serialize(explicit).replace(/^\?/, "");
  if (query === "") return "";
  return query
    .split("&")
    .sort((a, b) => a.split("=")[0]!.localeCompare(b.split("=")[0]!))
    .join("&");
}

export function canonicalQueryFromSearch(search: URLSearchParams, place: string): string {
  return canonicalQuery({ ...load(search), place });
}

const ZOOM_TOLERANCE = 0.5;
const PIXEL_TOLERANCE = 50;
const TILE_SIZE = 512;

function mercator([lng, lat]: readonly [number, number]): [number, number] {
  const sin = Math.sin((lat * Math.PI) / 180);
  return [(lng + 180) / 360, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
}

function pixelDistance(a: readonly [number, number], b: readonly [number, number], zoom: number): number {
  const [ax, ay] = mercator(a);
  const [bx, by] = mercator(b);
  const dx = Math.abs(ax - bx);
  return Math.hypot(Math.min(dx, 1 - dx), ay - by) * TILE_SIZE * 2 ** zoom;
}

export function isSameSavedView(a: string, b: string): boolean {
  if (a === b) return true;
  const stateA = load(new URLSearchParams(a));
  const stateB = load(new URLSearchParams(b));
  if (Math.abs(stateA.zoom - stateB.zoom) > ZOOM_TOLERANCE) return false;
  if (pixelDistance(stateA.center, stateB.center, Math.max(stateA.zoom, stateB.zoom)) > PIXEL_TOLERANCE) return false;
  return canonicalQuery({ ...stateA, center: stateB.center, zoom: stateB.zoom }) === canonicalQuery(stateB);
}
