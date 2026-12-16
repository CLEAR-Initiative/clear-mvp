"use client";

import type { MapMouseEvent } from "mapbox-gl";
import { useEffect, useState } from "react";
import { useMap } from "react-map-gl/mapbox";
import { useMapInteractions } from "../../interactions";
import { isOverMarker } from "../contextual/use-inspected-unit";
import { DETECTION_LAYER_IDS } from "../detection-layers";
import { FACILITY_CIRCLE_IDS } from "./ids";

const ABOVE_OR_BESIDE: string[] = [...Object.values(DETECTION_LAYER_IDS), ...FACILITY_CIRCLE_IDS];

export type InspectedFacility = { properties: Record<string, unknown>; lngLat: [number, number] };

export function useInspectedFacility(circleLayerId: string, enabled: boolean): InspectedFacility | null {
  const { current: mapRef } = useMap();
  const { registerInspectLayer } = useMapInteractions();
  const [facility, setFacility] = useState<InspectedFacility | null>(null);

  useEffect(() => (enabled ? registerInspectLayer(circleLayerId) : undefined), [enabled, circleLayerId, registerInspectLayer]);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map || !enabled) return;
    const container = map.getCanvasContainer();
    let pointerType = "mouse";

    const facilityAt = (event: MapMouseEvent): InspectedFacility | null => {
      if (isOverMarker(event)) return null;
      const layers = ABOVE_OR_BESIDE.filter((id) => map.getLayer(id));
      const top = layers.length > 0 ? map.queryRenderedFeatures(event.point, { layers })[0] : undefined;
      if (!top || top.layer?.id !== circleLayerId) return null;
      const lngLat: [number, number] =
        top.geometry.type === "Point"
          ? [top.geometry.coordinates[0] ?? event.lngLat.lng, top.geometry.coordinates[1] ?? event.lngLat.lat]
          : [event.lngLat.lng, event.lngLat.lat];
      return { properties: top.properties ?? {}, lngLat };
    };

    const onPointer = (event: PointerEvent) => {
      pointerType = event.pointerType;
    };
    const onMouseMove = (event: MapMouseEvent) => {
      if (pointerType !== "touch") setFacility(facilityAt(event));
    };
    const onMouseLeave = () => {
      if (pointerType !== "touch") setFacility(null);
    };
    const onClick = (event: MapMouseEvent) => {
      if (pointerType === "touch") setFacility(facilityAt(event));
    };
    const onMoveStart = () => setFacility(null);

    container.addEventListener("pointerdown", onPointer, true);
    container.addEventListener("pointermove", onPointer, true);
    map.on("mousemove", circleLayerId, onMouseMove);
    map.on("mouseleave", circleLayerId, onMouseLeave);
    map.on("click", onClick);
    map.on("movestart", onMoveStart);
    return () => {
      container.removeEventListener("pointerdown", onPointer, true);
      container.removeEventListener("pointermove", onPointer, true);
      map.off("mousemove", circleLayerId, onMouseMove);
      map.off("mouseleave", circleLayerId, onMouseLeave);
      map.off("click", onClick);
      map.off("movestart", onMoveStart);
      setFacility(null);
    };
  }, [mapRef, circleLayerId, enabled]);

  return enabled ? facility : null;
}
