import { isContextualLayerId } from "~/lib/contextual-layers";

export const BOUNDARIES_TOP_ID = "map-v2-marker-boundaries-top";
export const BOUNDARIES_BOTTOM_ID = "map-v2-marker-boundaries-bottom";

export function markerId(id: string): string {
  return `map-v2-marker-${id}`;
}

export function slotBeforeIds(ids: readonly string[], labelAnchorId: string | undefined): (string | undefined)[] {
  return ids.map((id, i) => {
    const previous = ids[i - 1];
    if (isContextualLayerId(id) && (previous === undefined || !isContextualLayerId(previous))) return BOUNDARIES_BOTTOM_ID;
    return previous === undefined ? labelAnchorId : markerId(previous);
  });
}
