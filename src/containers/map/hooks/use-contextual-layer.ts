import { useCallback } from "react";
import { isAreaFigureId, isPointLayerId, type AreaFigureId, type PointLayerId } from "~/lib/contextual-layers";
import { useActiveLayers, type ActiveLayer } from "./use-active-layers";

export function withContextualLayer(layers: ActiveLayer[], id: AreaFigureId | null): ActiveLayer[] {
  const previous = layers.find((layer) => isAreaFigureId(layer.id));
  const rest = layers.filter((layer) => !isAreaFigureId(layer.id));
  if (!id) return rest;
  return [...rest, { id, visibility: true, opacity: previous?.opacity ?? 1 }];
}

export function withPointLayer(layers: ActiveLayer[], id: PointLayerId, on: boolean): ActiveLayer[] {
  const rest = layers.filter((layer) => layer.id !== id);
  if (!on) return rest;
  const areaIndex = rest.findIndex((layer) => isAreaFigureId(layer.id));
  const at = areaIndex === -1 ? rest.length : areaIndex;
  return [...rest.slice(0, at), { id, visibility: true, opacity: 1 }, ...rest.slice(at)];
}

export function useContextualLayer() {
  const [layers, { setLayers }] = useActiveLayers();
  const active = layers.find((layer) => isAreaFigureId(layer.id));
  const layer = active && isAreaFigureId(active.id) ? active.id : null;
  const pointLayers = new Set(layers.map((entry) => entry.id).filter(isPointLayerId));

  const setLayer = useCallback(
    (id: AreaFigureId | null) => void setLayers((current) => withContextualLayer(current, id)),
    [setLayers],
  );

  const setPointLayer = useCallback(
    (id: PointLayerId, on: boolean) => void setLayers((current) => withPointLayer(current, id, on)),
    [setLayers],
  );

  return { layer, pointLayers, setLayer, setPointLayer };
}
