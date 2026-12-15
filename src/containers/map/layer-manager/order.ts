import { isAreaFigureId, isPointLayerId } from "~/lib/contextual-layers";

export const BOUNDARIES_TOP_ID = "map-v2-marker-boundaries-top";
export const BOUNDARIES_BOTTOM_ID = "map-v2-marker-boundaries-bottom";
export const POINTS_TOP_ID = "map-v2-marker-points-top";

export function markerId(id: string): string {
  return `map-v2-marker-${id}`;
}

type Band = "detection" | "point" | "area";

function bandOf(id: string): Band {
  if (isAreaFigureId(id)) return "area";
  if (isPointLayerId(id)) return "point";
  return "detection";
}

export function slotBeforeIds(ids: readonly string[], labelAnchorId: string | undefined): (string | undefined)[] {
  const anchors: Record<Band, string | undefined> = {
    detection: labelAnchorId,
    point: POINTS_TOP_ID,
    area: BOUNDARIES_BOTTOM_ID,
  };
  const previousInBand: Partial<Record<Band, string>> = {};
  return ids.map((id) => {
    const band = bandOf(id);
    const previous = previousInBand[band];
    previousInBand[band] = id;
    return previous === undefined ? anchors[band] : markerId(previous);
  });
}
