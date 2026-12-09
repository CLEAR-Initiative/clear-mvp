import { useCallback } from "react";
import { isContextualLayerId, type ContextualLayerId } from "~/lib/contextual-layers";
import { useActiveLayers, type ActiveLayer } from "./use-active-layers";

export function withContextualLayer(layers: ActiveLayer[], id: ContextualLayerId | null): ActiveLayer[] {
  const previous = layers.find((layer) => isContextualLayerId(layer.id));
  const rest = layers.filter((layer) => !isContextualLayerId(layer.id));
  if (!id) return rest;
  return [...rest, { id, visibility: true, opacity: previous?.opacity ?? 1 }];
}

export function useContextualLayer() {
  const [layers, { setLayers }] = useActiveLayers();
  const active = layers.find((layer) => isContextualLayerId(layer.id));
  const layer = active && isContextualLayerId(active.id) ? active.id : null;

  const setLayer = useCallback(
    (id: ContextualLayerId | null) => void setLayers((current) => withContextualLayer(current, id)),
    [setLayers],
  );

  return { layer, setLayer };
}
