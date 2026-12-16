import { useCallback } from "react";
import { isContextualLayerId, type ContextualLayerId } from "~/lib/contextual-layers";
import { bandRank } from "../layer-manager/order";
import { useActiveLayers, type ActiveLayer } from "./use-active-layers";

export function withContextualLayer(layers: ActiveLayer[], id: ContextualLayerId, on: boolean): ActiveLayer[] {
  const rest = layers.filter((layer) => layer.id !== id);
  if (!on) return rest;
  const rank = bandRank(id);
  const bandStart = rest.findIndex((layer) => bandRank(layer.id) >= rank);
  const at = bandStart === -1 ? rest.length : bandStart;
  return [...rest.slice(0, at), { id, visibility: true, opacity: 1 }, ...rest.slice(at)];
}

export function useContextualLayer() {
  const [layers, { setLayers }] = useActiveLayers();
  const active: ReadonlySet<ContextualLayerId> = new Set(layers.map((layer) => layer.id).filter(isContextualLayerId));

  const setLayer = useCallback(
    (id: ContextualLayerId, on: boolean) => void setLayers((current) => withContextualLayer(current, id, on)),
    [setLayers],
  );

  return { active, setLayer };
}
