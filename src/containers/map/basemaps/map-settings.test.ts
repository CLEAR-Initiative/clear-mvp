import { describe, expect, it } from "vitest";
import { findRoadsAnchorId, roadsFolderId, settingOf } from "./map-settings";

const layer = (id: string, type: string, featureComponent?: string) => ({
  id,
  type,
  metadata: featureComponent ? { "mapbox:featureComponent": featureComponent } : undefined,
});

const streets = (id: string, type: string, sourceLayer: string, source = "composite") => ({
  id,
  type,
  source,
  "source-layer": sourceLayer,
});

describe("settingOf", () => {
  it("puts road lines, footpaths, road names and shields under Roads", () => {
    expect(settingOf(layer("road-simple", "line", "road-network"))).toBe("roads");
    expect(settingOf(layer("road-label-simple", "symbol", "road-network"))).toBe("roads");
    expect(settingOf(layer("road-number-shield", "symbol", "road-network"))).toBe("roads");
    expect(settingOf(layer("road-path", "line", "walking-cycling"))).toBe("roads");
    expect(settingOf(layer("path-pedestrian-label", "symbol", "walking-cycling"))).toBe("roads");
  });

  it("puts every other basemap text and icon under Labels, stations and airports included", () => {
    expect(settingOf(layer("settlement-label", "symbol", "place-labels"))).toBe("labels");
    expect(settingOf(layer("poi-label", "symbol", "point-of-interest-labels"))).toBe("labels");
    expect(settingOf(layer("water-line-label", "symbol", "natural-features"))).toBe("labels");
    expect(settingOf(layer("airport-label", "symbol", "transit"))).toBe("labels");
    expect(settingOf(layer("transit-label", "symbol", "transit"))).toBe("labels");
  });

  it("never toggles rail lines, land, water or boundaries", () => {
    expect(settingOf(layer("road-rail", "line", "transit"))).toBeUndefined();
    expect(settingOf(layer("water", "fill", "land-and-water"))).toBeUndefined();
    expect(settingOf(layer("admin-0-boundary", "line", "admin-boundaries"))).toBeUndefined();
  });

  it("never toggles our own layers, which carry no Mapbox feature metadata", () => {
    expect(settingOf(layer("signals-points", "symbol"))).toBeUndefined();
    expect(settingOf(layer("topography-contours", "line"))).toBeUndefined();
  });
});

describe("settingOf on a style without feature metadata", () => {
  it("puts road lines and road names under Roads", () => {
    expect(settingOf(streets("road-primary", "line", "road"))).toBe("roads");
    expect(settingOf(streets("road-label", "symbol", "road"))).toBe("roads");
  });

  it("puts every other basemap symbol under Labels", () => {
    expect(settingOf(streets("settlement-major-label", "symbol", "place_label"))).toBe("labels");
    expect(settingOf(streets("water-point-label", "symbol", "natural_label"))).toBe("labels");
  });

  it("never toggles rail, land, water or boundaries", () => {
    expect(settingOf(streets("road-rail", "line", "road"))).toBeUndefined();
    expect(settingOf(streets("bridge-rail", "line", "road"))).toBeUndefined();
    expect(settingOf(streets("water", "fill", "water"))).toBeUndefined();
    expect(settingOf(streets("admin-0-boundary", "line", "admin"))).toBeUndefined();
  });

  it("never toggles layers from another source, such as the hidden Sudan layers", () => {
    expect(
      settingOf(streets("sd-admin-boundaries-adm1", "line", "road", "mapbox://nrc-syntrofi.e6tyejglarlb")),
    ).toBeUndefined();
    expect(settingOf(streets("sd-label", "symbol", "place_label", "mapbox://nrc-syntrofi.e6tyejglarlb"))).toBeUndefined();
  });

  it("uses feature metadata over source-layer when a layer has both", () => {
    expect(
      settingOf({ ...streets("road-rail", "line", "road"), metadata: { "mapbox:featureComponent": "transit" } }),
    ).toBeUndefined();
  });
});

describe("settingOf on a style with a Roads folder", () => {
  const ROADS = "6d6f23adac200ef12c1884a767332ec3";
  const BASEMAP = "3f1da72ca81d3243d5e9f768b88f75eb";
  const inFolder = (id: string, type: string, sourceLayer: string, folder: string) => ({
    ...streets(id, type, sourceLayer),
    metadata: { "mapbox:group": folder },
  });

  it("puts every layer in the folder under Roads, rail included", () => {
    expect(settingOf(inFolder("road-primary", "line", "road", ROADS), ROADS)).toBe("roads");
    expect(settingOf(inFolder("road-rail", "line", "road", ROADS), ROADS)).toBe("roads");
  });

  it("never toggles road-source layers outside the folder, such as bridges and tunnels", () => {
    expect(settingOf(inFolder("bridge-motorway-trunk", "line", "road", BASEMAP), ROADS)).toBeUndefined();
    expect(settingOf(inFolder("tunnel-street-minor", "line", "road", BASEMAP), ROADS)).toBeUndefined();
  });

  it("puts road names under Labels", () => {
    expect(settingOf(inFolder("road-label", "symbol", "road", "labels"), ROADS)).toBe("labels");
  });
});

describe("roadsFolderId", () => {
  it("finds the folder by its name, since each style gives it its own id", () => {
    const style = {
      metadata: {
        "mapbox:groups": {
          "3f1da72ca81d3243d5e9f768b88f75eb": { name: "Basemap", collapsed: true },
          "6d6f23adac200ef12c1884a767332ec3": { name: "Roads", collapsed: true },
        },
      },
    };
    expect(roadsFolderId(style)).toBe("6d6f23adac200ef12c1884a767332ec3");
  });

  it("finds nothing on a style without folders", () => {
    expect(roadsFolderId({})).toBeUndefined();
  });
});

describe("findRoadsAnchorId", () => {
  it("returns the lowest layer of the style's Roads folder", () => {
    const inFolder = (id: string, type: string, group: string) => ({ id, type, metadata: { "mapbox:group": group } });
    const style = {
      metadata: { "mapbox:groups": { a1: { name: "Basemap" }, r1: { name: "Roads" } } },
      layers: [inFolder("land", "background", "a1"), inFolder("road-minor-low", "line", "r1"), inFolder("road-primary", "line", "r1")],
    };
    expect(findRoadsAnchorId(style)).toBe("road-minor-low");
  });

  it("falls back to the lowest Mapbox road line on a style without a Roads folder", () => {
    const style = { layers: [layer("water", "fill", "land-and-water"), layer("road-path", "line", "walking-cycling")] };
    expect(findRoadsAnchorId(style)).toBe("road-path");
  });
});
