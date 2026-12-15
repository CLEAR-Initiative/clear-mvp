"use client";

import type { MapMouseEvent } from "mapbox-gl";
import { useEffect, useState } from "react";
import { useMap } from "react-map-gl/mapbox";
import { useMapInteractions } from "../../interactions";
import { DETECTION_LAYER_IDS } from "../detection-layers";
import { FACILITY_CIRCLE_IDS } from "../facilities/ids";

const ABOVE_AREAS: string[] = [...Object.values(DETECTION_LAYER_IDS), ...FACILITY_CIRCLE_IDS];

export type InspectedUnit = { locationId: string; name: string; lngLat: [number, number] };

export function isOverMarker(event: MapMouseEvent): boolean {
  const target = event.originalEvent.target;
  return target instanceof Element && target.closest(".mapboxgl-marker") !== null;
}

export function useInspectedUnit(fillLayerId: string, enabled: boolean): InspectedUnit | null {
  const { current: mapRef } = useMap();
  const { registerInspectLayer } = useMapInteractions();
  const [unit, setUnit] = useState<InspectedUnit | null>(null);

  useEffect(() => (enabled ? registerInspectLayer(fillLayerId) : undefined), [enabled, fillLayerId, registerInspectLayer]);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map || !enabled) {
      setUnit(null);
      return;
    }
    const container = map.getCanvasContainer();
    let pointerType = "mouse";

    const unitAt = (event: MapMouseEvent): InspectedUnit | null => {
      if (isOverMarker(event) || !map.getLayer(fillLayerId)) return null;
      const above = ABOVE_AREAS.filter((id) => map.getLayer(id));
      if (above.length > 0 && map.queryRenderedFeatures(event.point, { layers: above }).length > 0) return null;
      const properties = map.queryRenderedFeatures(event.point, { layers: [fillLayerId] })[0]?.properties;
      const locationId: unknown = properties?.locationId;
      const name: unknown = properties?.name;
      if (typeof locationId !== "string") return null;
      return { locationId, name: typeof name === "string" ? name : "", lngLat: [event.lngLat.lng, event.lngLat.lat] };
    };

    const onPointer = (event: PointerEvent) => {
      pointerType = event.pointerType;
    };
    const onMouseMove = (event: MapMouseEvent) => {
      if (pointerType !== "touch") setUnit(unitAt(event));
    };
    const onMouseLeave = () => {
      if (pointerType !== "touch") setUnit(null);
    };
    const onClick = (event: MapMouseEvent) => {
      if (pointerType === "touch") setUnit(unitAt(event));
    };
    const onMoveStart = () => setUnit(null);

    container.addEventListener("pointerdown", onPointer, true);
    container.addEventListener("pointermove", onPointer, true);
    map.on("mousemove", fillLayerId, onMouseMove);
    map.on("mouseleave", fillLayerId, onMouseLeave);
    map.on("click", onClick);
    map.on("movestart", onMoveStart);
    return () => {
      container.removeEventListener("pointerdown", onPointer, true);
      container.removeEventListener("pointermove", onPointer, true);
      map.off("mousemove", fillLayerId, onMouseMove);
      map.off("mouseleave", fillLayerId, onMouseLeave);
      map.off("click", onClick);
      map.off("movestart", onMoveStart);
    };
  }, [mapRef, fillLayerId, enabled]);

  return unit;
}
