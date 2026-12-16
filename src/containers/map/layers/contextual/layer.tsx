"use client";

import { useEffect } from "react";
import { Layer, Source } from "react-map-gl/mapbox";
import type { AreaFigureId } from "~/lib/contextual-layers";
import { reportHandledError } from "~/lib/report-handled-error";
import { useThemeColors } from "../../hooks/use-theme-color";
import type { LayerProps } from "../types";
import { CLASS_TOKENS, HOVER_TOKENS, RAMP_CLASSES } from "./config";
import { useMapInteractions } from "../../interactions";
import { fillLayerId, useAreaInspection } from "./inspection";
import { useContextualData } from "./use-contextual-data";

export function ContextualLayer({ layer, beforeId, opacity, visible, onStatusChange }: LayerProps & { layer: AreaFigureId }) {
  const shown = visible && opacity > 0;
  const { status, features, valuesError, boundariesError } = useContextualData(layer);
  const colors = useThemeColors(CLASS_TOKENS[layer]);
  const hover = useThemeColors(HOVER_TOKENS);
  const fillId = fillLayerId(layer);
  const drawn = features !== undefined && status === "ready";
  const inspectable = shown && drawn;
  const { registerInspectLayer } = useMapInteractions();
  const { inspection, registerFill } = useAreaInspection();
  const hovered = inspection?.units[layer]?.locationId ?? null;

  useEffect(() => (inspectable ? registerInspectLayer(fillId) : undefined), [inspectable, fillId, registerInspectLayer]);

  useEffect(() => (inspectable ? registerFill(layer) : undefined), [inspectable, layer, registerFill]);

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

  return (
    <Source id={layer} type="geojson" data={features}>
      <Layer
        id={fillId}
        type="fill"
        beforeId={beforeId}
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
        beforeId={beforeId}
        filter={["==", ["get", "locationId"], hovered ?? ""]}
        layout={{ visibility: shown && hovered ? "visible" : "none", "line-join": "round" }}
        paint={{ "line-color": hover.outline, "line-width": 2, "line-opacity": opacity }}
      />
    </Source>
  );
}
