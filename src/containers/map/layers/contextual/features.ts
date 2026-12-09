import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { CONTEXTUAL_LAYERS, classify, type ContextualLayerId } from "~/lib/contextual-layers";
import { isPaintableBoundaryGeometry } from "~/lib/geo/country-mask";
import type { ClassKey } from "./config";

export type UnitProperties = { locationId: string; name: string; cls: ClassKey };

export function toUnitFeatures(
  id: ContextualLayerId,
  polygons: ReadonlyArray<{ id: string; name: string; geometry: unknown }>,
  units: ReadonlyArray<{ locationId: string; value: number | null }>,
): FeatureCollection<Polygon | MultiPolygon, UnitProperties> {
  const values = new Map(units.map((unit) => [unit.locationId, unit.value]));
  const features: Feature<Polygon | MultiPolygon, UnitProperties>[] = [];
  for (const polygon of polygons) {
    const geometry = polygon.geometry as Polygon | MultiPolygon | null;
    if (!geometry || !isPaintableBoundaryGeometry(geometry)) continue;
    const cls = classify(values.get(polygon.id), CONTEXTUAL_LAYERS[id]);
    features.push({
      type: "Feature",
      geometry,
      properties: { locationId: polygon.id, name: polygon.name, cls: String(cls) as ClassKey },
    });
  }
  return { type: "FeatureCollection", features };
}
