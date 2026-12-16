import { featureComponent, streetsSourceLayer, type StyleLayer } from "./feature-component";

export type MapSetting = "roads" | "labels";

const ROAD_COMPONENTS: ReadonlySet<string> = new Set(["road-network", "walking-cycling"]);

const ROADS_FOLDER_NAME = "Roads";

const isStreetsRoad = (layer: StyleLayer) =>
  streetsSourceLayer(layer) === "road" && !layer.id.endsWith("-rail");

const metadataOf = (value: unknown) =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;

export function roadsFolderId(style: { metadata?: unknown } | undefined): string | undefined {
  const groups = metadataOf(metadataOf(style?.metadata)?.["mapbox:groups"]);
  if (!groups) return undefined;
  return Object.keys(groups).find((id) => metadataOf(groups[id])?.name === ROADS_FOLDER_NAME);
}

export function settingOf(layer: StyleLayer, roadsFolder?: string): MapSetting | undefined {
  if (roadsFolder !== undefined) return folderSettingOf(layer, roadsFolder);
  const component = featureComponent(layer);
  if (component === undefined) return streetsSettingOf(layer);
  if (ROAD_COMPONENTS.has(component)) return "roads";
  if (layer.type === "symbol") return "labels";
  return undefined;
}

export function findRoadsAnchorId(
  style: { metadata?: unknown; layers?: ReadonlyArray<StyleLayer> } | undefined,
): string | undefined {
  const roadsFolder = roadsFolderId(style);
  return style?.layers?.find((layer) => settingOf(layer, roadsFolder) === "roads")?.id;
}

function folderSettingOf(layer: StyleLayer, roadsFolder: string): MapSetting | undefined {
  if (metadataOf(layer.metadata)?.["mapbox:group"] === roadsFolder) return "roads";
  if (streetsSourceLayer(layer) !== undefined && layer.type === "symbol") return "labels";
  return undefined;
}

function streetsSettingOf(layer: StyleLayer): MapSetting | undefined {
  const sourceLayer = streetsSourceLayer(layer);
  if (sourceLayer === undefined) return undefined;
  if (sourceLayer === "road") return isStreetsRoad(layer) ? "roads" : undefined;
  if (layer.type === "symbol") return "labels";
  return undefined;
}
