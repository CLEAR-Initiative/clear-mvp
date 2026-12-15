import { featureComponent, streetsSourceLayer, type StyleLayer } from "./feature-component";

export type MapSetting = "roads" | "labels";

const ROAD_COMPONENTS: ReadonlySet<string> = new Set(["road-network", "walking-cycling"]);

const isStreetsRoad = (layer: StyleLayer) =>
  streetsSourceLayer(layer) === "road" && !layer.id.endsWith("-rail");

export function settingOf(layer: StyleLayer): MapSetting | undefined {
  const component = featureComponent(layer);
  if (component === undefined) return streetsSettingOf(layer);
  if (ROAD_COMPONENTS.has(component)) return "roads";
  if (layer.type === "symbol") return "labels";
  return undefined;
}

function streetsSettingOf(layer: StyleLayer): MapSetting | undefined {
  const sourceLayer = streetsSourceLayer(layer);
  if (sourceLayer === undefined) return undefined;
  if (sourceLayer === "road") return isStreetsRoad(layer) ? "roads" : undefined;
  if (layer.type === "symbol") return "labels";
  return undefined;
}

export function isRestyledRoad(layer: StyleLayer): boolean {
  if (layer.type !== "line") return false;
  return featureComponent(layer) === "road-network" || isStreetsRoad(layer);
}
