import type { LngLatLike } from "mapbox-gl";
import type { MapRef } from "react-map-gl/mapbox";
import type { MapOffset } from "./hooks/use-map-offset";

export const FIT_DURATION_MS = 900;
export const FIT_MARGIN = 24;

export function boundsCamera(
  map: MapRef,
  bounds: [number, number, number, number],
  offset: MapOffset,
  opts?: { maxZoom?: number },
): { center: LngLatLike; zoom: number } | undefined {
  // A padding passed to cameraForBounds replaces the map's own padding instead of adding to it.
  const padding = {
    top: offset.top + FIT_MARGIN,
    right: offset.right + FIT_MARGIN,
    bottom: offset.bottom + FIT_MARGIN,
    left: offset.left + FIT_MARGIN,
  };
  const camera = map.cameraForBounds(bounds, {
    padding,
    ...(opts?.maxZoom === undefined ? {} : { maxZoom: opts.maxZoom }),
  });
  if (!camera?.center || camera.zoom === undefined) return undefined;
  return { center: camera.center, zoom: camera.zoom };
}
