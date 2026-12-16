import { isAreaFigureId, isPointLayerId } from "~/lib/contextual-layers";

export const BOUNDARIES_TOP_ID = "map-v2-marker-boundaries-top";
export const BOUNDARIES_BOTTOM_ID = "map-v2-marker-boundaries-bottom";
export const POINTS_TOP_ID = "map-v2-marker-points-top";
export const AREAS_TOP_ID = "map-v2-marker-areas-top";

export function markerId(id: string): string {
  return `map-v2-marker-${id}`;
}

export type Band = "detection" | "point" | "area";

export const BAND_ORDER: readonly Band[] = ["detection", "point", "area"];

export function bandOf(id: string): Band {
  if (isAreaFigureId(id)) return "area";
  if (isPointLayerId(id)) return "point";
  return "detection";
}

export function bandRank(id: string): number {
  return BAND_ORDER.indexOf(bandOf(id));
}

export function sortByBand<T extends { id: string }>(layers: readonly T[]): T[] {
  return [...layers].sort((a, b) => bandRank(a.id) - bandRank(b.id));
}

export function moveWithinBand<T extends { id: string }>(
  layers: T[],
  band: Band,
  from: number,
  to: number,
): T[] {
  const slots = layers.flatMap((layer, index) => (bandOf(layer.id) === band ? [index] : []));
  if (from === to || !(from in slots) || !(to in slots)) return layers;
  const members = slots.map((index) => layers[index]);
  const [moved] = members.splice(from, 1);
  members.splice(to, 0, moved);
  const next = [...layers];
  slots.forEach((index, i) => {
    next[index] = members[i];
  });
  return next;
}

export function slotBeforeIds(ids: readonly string[], labelAnchorId: string | undefined): (string | undefined)[] {
  const anchors: Record<Band, string | undefined> = {
    detection: labelAnchorId,
    point: POINTS_TOP_ID,
    area: AREAS_TOP_ID,
  };
  const previousInBand: Partial<Record<Band, string>> = {};
  return ids.map((id) => {
    const band = bandOf(id);
    const previous = previousInBand[band];
    previousInBand[band] = id;
    return previous === undefined ? anchors[band] : markerId(previous);
  });
}
