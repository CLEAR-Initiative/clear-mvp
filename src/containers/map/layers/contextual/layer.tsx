"use client";

import { useEffect } from "react";
import { Layer, Source } from "react-map-gl/mapbox";
import type { ContextualLayerId } from "~/lib/contextual-layers";
import { reportHandledError } from "~/lib/report-handled-error";
import { useThemeColors } from "../../hooks/use-theme-color";
import { markerId } from "../../layer-manager/order";
import type { LayerProps } from "../types";
import { CLASS_TOKENS, HOVER_TOKENS, RAMP_CLASSES } from "./config";
import { useContextualData } from "./use-contextual-data";
import { ContextualTooltip } from "./tooltip";
import { useInspectedUnit } from "./use-inspected-unit";

export function ContextualLayer({ layer, opacity, visible, onStatusChange }: LayerProps & { layer: ContextualLayerId }) {
  const shown = visible && opacity > 0;
  const { status, values, unitsById, features, valuesError, boundariesError } = useContextualData(layer);
  const colors = useThemeColors(CLASS_TOKENS[layer]);
  const hover = useThemeColors(HOVER_TOKENS);
  const fillId = `${layer}-fill`;
  const drawn = features !== undefined && status === "ready";
  const inspected = useInspectedUnit(fillId, shown && drawn);
  const hovered = inspected?.locationId ?? null;

  const loading = shown && status === "loading";

  useEffect(() => {
    onStatusChange({ loading, error: false });
  }, [loading, onStatusChange]);

  useEffect(() => {
    if (valuesError) reportHandledError(valuesError, { feature: "map-v2-contextual", stage: "values" });
  }, [valuesError]);

  useEffect(() => {
    if (boundariesError) reportHandledError(boundariesError, { feature: "map-v2-contextual", stage: "boundaries" });
  }, [boundariesError]);

  if (!drawn) return null;

  const below = markerId(layer);

  return (
    <Source id={layer} type="geojson" data={features}>
      <Layer
        id={fillId}
        type="fill"
        beforeId={below}
        layout={{ visibility: shown ? "visible" : "none" }}
        paint={{
          "fill-color": [
            "match",
            ["get", "cls"],
            ...RAMP_CLASSES.flatMap((cls) => [cls, colors[cls]]),
            "zero", colors.zero,
            colors["no-data"],
          ],
          "fill-opacity": opacity,
        }}
      />
      <Layer
        id={`${layer}-hover`}
        type="line"
        beforeId={below}
        filter={["==", ["get", "locationId"], hovered ?? ""]}
        layout={{ visibility: shown && hovered ? "visible" : "none", "line-join": "round" }}
        paint={{ "line-color": hover.outline, "line-width": 2, "line-opacity": opacity }}
      />
      {inspected && shown && (
        <ContextualTooltip
          layer={layer}
          inspected={inspected}
          unit={unitsById.get(inspected.locationId)}
          summaryPeriod={values?.period ?? null}
        />
      )}
    </Source>
  );
}
