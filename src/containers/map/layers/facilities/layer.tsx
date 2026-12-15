"use client";

import { useEffect } from "react";
import { Layer, Source, useMap } from "react-map-gl/mapbox";
import { CONTEXTUAL_LAYERS, POINT_LAYER_IDS, type PointLayerId } from "~/lib/contextual-layers";
import { reportHandledError } from "~/lib/report-handled-error";
import { useThemeColors } from "../../hooks/use-theme-color";
import { markerId } from "../../layer-manager/order";
import type { LayerProps } from "../types";
import { facilityCircleId, facilitySourceId } from "./ids";
import { isSourceFailure, type SourceErrorEvent } from "./source-error";
import { hasFacilityError, setFacilityError, useFacilitySource } from "./source-state";
import { FacilityTooltip } from "./tooltip";
import { useInspectedFacility } from "./use-inspected-facility";

const TOKENS = Object.fromEntries(
  POINT_LAYER_IDS.map((id) => [id, { fill: CONTEXTUAL_LAYERS[id].colorToken, stroke: "--map-facility-stroke" }]),
) as Record<PointLayerId, { fill: string; stroke: string }>;

export function FacilityLayer({ layer, opacity, visible, onStatusChange }: LayerProps & { layer: PointLayerId }) {
  const { current: mapRef } = useMap();
  const { tileset, sourceLayer } = CONTEXTUAL_LAYERS[layer];
  const colors = useThemeColors(TOKENS[layer]);
  const { error, attempt } = useFacilitySource(layer);
  const shown = visible && opacity > 0;
  const sourceId = facilitySourceId(layer);
  const circleId = facilityCircleId(layer);
  const inspected = useInspectedFacility(circleId, shown && !error);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    const report = () => {
      const loading = map.getSource(sourceId) !== undefined && !map.isSourceLoaded(sourceId);
      onStatusChange({ loading: shown && loading && !hasFacilityError(layer), error: shown && hasFacilityError(layer) });
    };
    const onSourceData = (event: { sourceId?: string }) => {
      if (event.sourceId === sourceId) report();
    };
    const onError = (event: SourceErrorEvent & { error: { message: string } }) => {
      if (!isSourceFailure(event, sourceId)) return;
      reportHandledError(event.error, { feature: "map-v2-facilities", stage: "tiles" });
      setFacilityError(layer, true);
      report();
    };
    report();
    map.on("sourcedata", onSourceData);
    map.on("idle", report);
    map.on("error", onError);
    return () => {
      map.off("sourcedata", onSourceData);
      map.off("idle", report);
      map.off("error", onError);
    };
  }, [mapRef, sourceId, layer, shown, attempt, onStatusChange]);

  useEffect(() => () => setFacilityError(layer, false), [layer]);

  return (
    <Source key={attempt} id={sourceId} type="vector" url={`mapbox://${tileset}`}>
      <Layer
        id={circleId}
        type="circle"
        source-layer={sourceLayer}
        beforeId={markerId(layer)}
        layout={{ visibility: shown ? "visible" : "none" }}
        paint={{
          "circle-color": colors.fill,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 2.5, 10, 4, 14, 6],
          "circle-stroke-color": colors.stroke,
          "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 10, 1, 14, 1.5],
          "circle-opacity": opacity,
          "circle-stroke-opacity": opacity,
        }}
      />
      {inspected && shown && <FacilityTooltip layer={layer} inspected={inspected} />}
    </Source>
  );
}
