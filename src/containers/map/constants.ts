export const PROJECTION = "globe";

export const ZOOM_RANGE = { min: 0, max: 22 } as const;

export const BASEMAP_IDS = ["simple", "satellite", "topography"] as const;

export type BasemapId = (typeof BASEMAP_IDS)[number];

export const DEFAULT_BASEMAP: BasemapId = "simple";

export const BASEMAP_STYLES: Record<BasemapId, { light: string; dark: string }> = {
  simple: {
    light: "mapbox://styles/nrc-syntrofi/cmxnqf8jr001v01r3cd02at3x",
    dark: "mapbox://styles/nrc-syntrofi/cmxnqvchl001m01sgcyjrffn2",
  },
  topography: {
    light: "mapbox://styles/nrc-syntrofi/cmxnqf8jr001v01r3cd02at3x",
    dark: "mapbox://styles/nrc-syntrofi/cmxnqvchl001m01sgcyjrffn2",
  },
  satellite: {
    light: "mapbox://styles/mapbox/satellite-streets-v12",
    dark: "mapbox://styles/mapbox/satellite-streets-v12",
  },
};
