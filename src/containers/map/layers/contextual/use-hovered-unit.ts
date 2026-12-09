"use client";

import type { MapMouseEvent } from "mapbox-gl";
import { useEffect, useState } from "react";
import { useMap } from "react-map-gl/mapbox";
import { DETECTION_LAYER_IDS } from "../detection-layers";

const DETECTION_IDS: string[] = Object.values(DETECTION_LAYER_IDS);

function isOverMarker(event: MapMouseEvent): boolean {
  const target = event.originalEvent.target;
  return target instanceof Element && target.closest(".mapboxgl-marker") !== null;
}

export function useHoveredUnit(fillLayerId: string, enabled: boolean): string | null {
  const { current: mapRef } = useMap();
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map || !enabled) {
      setHovered(null);
      return;
    }
    const container = map.getCanvasContainer();
    let pointerType = "mouse";

    const onPointer = (event: PointerEvent) => {
      pointerType = event.pointerType;
    };
    const onMouseMove = (event: MapMouseEvent) => {
      if (pointerType === "touch") return;
      const detections = DETECTION_IDS.filter((id) => map.getLayer(id));
      const onDetection =
        isOverMarker(event) ||
        (detections.length > 0 && map.queryRenderedFeatures(event.point, { layers: detections }).length > 0);
      const unit = onDetection ? undefined : event.features?.[0]?.properties?.locationId;
      setHovered(typeof unit === "string" ? unit : null);
    };
    const onMouseLeave = () => setHovered(null);

    container.addEventListener("pointerdown", onPointer, true);
    container.addEventListener("pointermove", onPointer, true);
    map.on("mousemove", fillLayerId, onMouseMove);
    map.on("mouseleave", fillLayerId, onMouseLeave);
    return () => {
      container.removeEventListener("pointerdown", onPointer, true);
      container.removeEventListener("pointermove", onPointer, true);
      map.off("mousemove", fillLayerId, onMouseMove);
      map.off("mouseleave", fillLayerId, onMouseLeave);
    };
  }, [mapRef, fillLayerId, enabled]);

  return hovered;
}
