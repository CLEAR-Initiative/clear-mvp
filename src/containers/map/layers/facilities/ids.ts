import { POINT_LAYER_IDS, type PointLayerId } from "~/lib/contextual-layers";

export function facilityCircleId(id: PointLayerId): string {
  return `${id}-circle`;
}

export function facilitySourceId(id: PointLayerId): string {
  return `${id}-source`;
}

export const FACILITY_CIRCLE_IDS: readonly string[] = POINT_LAYER_IDS.map(facilityCircleId);
