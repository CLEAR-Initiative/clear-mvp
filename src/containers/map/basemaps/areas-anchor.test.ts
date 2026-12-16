import { describe, expect, it } from "vitest";
import { findAreasAnchorId } from "./areas-anchor";

const inFolder = (id: string, type: string, group: string, featureComponent?: string) => ({
  id,
  type,
  metadata: { "mapbox:group": group, ...(featureComponent && { "mapbox:featureComponent": featureComponent }) },
});

const groups = { "mapbox:groups": { b1: { name: "Basemap" }, r1: { name: "Roads" } } };

describe("findAreasAnchorId", () => {
  it("draws area figures under the roads when the Roads folder sits above land and water", () => {
    const style = {
      metadata: groups,
      layers: [
        inFolder("land", "background", "b1"),
        inFolder("water", "fill", "b1", "land-and-water"),
        inFolder("building", "fill", "b1", "buildings"),
        inFolder("road-minor", "line", "r1"),
        inFolder("road-primary", "line", "r1"),
      ],
    };
    expect(findAreasAnchorId(style)).toBe("road-minor");
  });

  it("draws area figures above land and water when the Roads folder sits below them", () => {
    const style = {
      metadata: groups,
      layers: [
        inFolder("land", "background", "b1"),
        inFolder("road-minor", "line", "r1"),
        inFolder("landuse", "fill", "b1", "land-and-water"),
        inFolder("water", "fill", "b1", "land-and-water"),
        inFolder("building", "fill", "b1", "buildings"),
      ],
    };
    expect(findAreasAnchorId(style)).toBe("building");
  });
});
