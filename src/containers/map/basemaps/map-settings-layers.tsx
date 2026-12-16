"use client";

import { useEffect } from "react";
import { useMap } from "react-map-gl/mapbox";
import { useMapSettings } from "../hooks/use-map-settings";
import { roadsFolderId, settingOf } from "./map-settings";

export function MapSettingsLayers() {
  const { current } = useMap();
  const [{ roads, labels }] = useMapSettings();

  useEffect(() => {
    const map = current?.getMap();
    if (!map) return;
    const visible = { roads, labels };

    const apply = () => {
      try {
        const style = map.getStyle();
        const roadsFolder = roadsFolderId(style);
        for (const layer of style?.layers ?? []) {
          const setting = settingOf(layer, roadsFolder);
          if (!setting) continue;
          map.setLayoutProperty(layer.id, "visibility", visible[setting] ? "visible" : "none");
        }
      } catch (error) {
        // Mapbox throws this while a new style loads; the style.load listener applies it then.
        if (!(error instanceof Error) || error.message !== "Style is not done loading") throw error;
      }
    };

    apply();
    map.on("style.load", apply);
    return () => {
      map.off("style.load", apply);
    };
  }, [current, roads, labels]);

  return null;
}
