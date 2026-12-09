import { isContextualLayerId } from "~/lib/contextual-layers";

export function markerId(id: string): string {
  return `map-v2-marker-${id}`;
}

export function slotBeforeIds(ids: readonly string[], labelAnchorId: string | undefined): (string | undefined)[] {
  return ids.map((_, i) => (i === 0 ? labelAnchorId : markerId(ids[i - 1]!)));
}

export function boundariesBeforeId(activeLayerIds: readonly string[], labelAnchorId: string | undefined): string | undefined {
  const bottom = activeLayerIds.findLast((id) => !isContextualLayerId(id));
  return bottom ? markerId(bottom) : labelAnchorId;
}
