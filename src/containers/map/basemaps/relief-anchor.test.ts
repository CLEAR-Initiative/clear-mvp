import { describe, expect, it } from "vitest";
import { findReliefAnchorId } from "./relief-anchor";

const layer = (id: string, featureComponent?: string) => ({
  id,
  type: "line",
  metadata: featureComponent ? { "mapbox:featureComponent": featureComponent } : undefined,
});

const streets = (id: string, type: string, sourceLayer: string, source = "composite") => ({
  id,
  type,
  source,
  "source-layer": sourceLayer,
});

const background = { id: "land", type: "background" };

describe("findReliefAnchorId", () => {
  it("puts relief above land and water and below everything drawn on top of them", () => {
    const layers = [
      layer("land", "land-and-water"),
      layer("water", "land-and-water"),
      layer("aeroway-polygon", "transit"),
      layer("road-simple", "road-network"),
    ];

    expect(findReliefAnchorId(layers)).toBe("aeroway-polygon");
  });

  it("skips layers without Mapbox feature metadata, such as our own data layers", () => {
    expect(findReliefAnchorId([layer("land", "land-and-water"), layer("signals")])).toBeUndefined();
  });

  it("on a style without feature metadata, puts relief above land and water and below structures, roads and labels", () => {
    const layers = [
      background,
      streets("national-park", "fill", "landuse_overlay"),
      streets("landuse", "fill", "landuse"),
      streets("waterway", "line", "waterway"),
      streets("water", "fill", "water"),
      streets("land-structure-polygon", "fill", "structure"),
      streets("road-primary", "line", "road"),
      streets("depth", "fill", "depth"),
    ];

    expect(findReliefAnchorId(layers)).toBe("land-structure-polygon");
  });

  it("skips layers from another source, such as the hidden Sudan layers", () => {
    const layers = [
      background,
      streets("gadm41-sdn-0", "fill", "v1p25rn8q0m3z2uvazla", "mapbox://nrc-syntrofi.v45r5f8a2a5p"),
      streets("road-primary", "line", "road"),
    ];

    expect(findReliefAnchorId(layers)).toBe("road-primary");
  });
});
