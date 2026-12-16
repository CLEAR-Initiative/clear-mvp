import type { StyleLayer } from "./feature-component";
import { findRoadsAnchorId } from "./map-settings";
import { isBaseLayer } from "./relief-anchor";

export function findAreasAnchorId(
  style: { metadata?: unknown; layers?: ReadonlyArray<StyleLayer> } | undefined,
): string | undefined {
  const layers = style?.layers ?? [];
  const roadsId = findRoadsAnchorId(style);
  const roadsIndex = layers.findIndex((layer) => layer.id === roadsId);
  const aboveBaseIndex = layers.findLastIndex(isBaseLayer) + 1;
  if (roadsIndex === -1 && aboveBaseIndex === 0) return undefined;
  return layers[Math.max(roadsIndex, aboveBaseIndex)]?.id;
}
