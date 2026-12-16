import { featureComponent, streetsSourceLayer, type StyleLayer } from "./feature-component";

const BASE_COMPONENT = "land-and-water";

const BASE_SOURCE_LAYERS: ReadonlySet<string> = new Set(["landuse", "landuse_overlay", "water", "waterway", "depth"]);

export function isBaseLayer(layer: StyleLayer): boolean {
  const component = featureComponent(layer);
  if (component !== undefined) return component === BASE_COMPONENT;
  const sourceLayer = streetsSourceLayer(layer);
  return sourceLayer !== undefined && BASE_SOURCE_LAYERS.has(sourceLayer);
}

function isAboveBase(layer: StyleLayer): boolean {
  return (featureComponent(layer) !== undefined || streetsSourceLayer(layer) !== undefined) && !isBaseLayer(layer);
}

export function findReliefAnchorId(layers: ReadonlyArray<StyleLayer> | undefined): string | undefined {
  return layers?.find(isAboveBase)?.id;
}
