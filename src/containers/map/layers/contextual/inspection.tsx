"use client";

import type { MapMouseEvent } from "mapbox-gl";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useMap } from "react-map-gl/mapbox";
import { isAreaFigureId, type AreaFigureId } from "~/lib/contextual-layers";
import { useActiveLayers } from "../../hooks/use-active-layers";
import { DETECTION_LAYER_IDS } from "../detection-layers";
import { FACILITY_CIRCLE_IDS } from "../facilities/ids";
import { ContextualTooltip } from "./tooltip";

const ABOVE_AREAS: string[] = [...Object.values(DETECTION_LAYER_IDS), ...FACILITY_CIRCLE_IDS];

export type InspectedUnit = { locationId: string; name: string };

export type AreaInspection = { lngLat: [number, number]; units: Partial<Record<AreaFigureId, InspectedUnit>> };

type AreaInspectionValue = {
  inspection: AreaInspection | null;
  registerFill: (layer: AreaFigureId) => () => void;
};

const AreaInspectionContext = createContext<AreaInspectionValue | null>(null);

export function fillLayerId(layer: AreaFigureId): string {
  return `${layer}-fill`;
}

export function isOverMarker(event: MapMouseEvent): boolean {
  const target = event.originalEvent.target;
  return target instanceof Element && target.closest(".mapboxgl-marker") !== null;
}

export function inspectedRows(activeIds: readonly string[], units: AreaInspection["units"]): AreaFigureId[] {
  return activeIds.filter(isAreaFigureId).filter((id) => units[id] !== undefined);
}

function onlyRegistered(inspection: AreaInspection | null, registered: ReadonlySet<AreaFigureId>): AreaInspection | null {
  if (!inspection) return null;
  const units = Object.fromEntries(
    Object.entries(inspection.units).filter(([layer]) => registered.has(layer as AreaFigureId)),
  );
  return Object.keys(units).length > 0 ? { ...inspection, units } : null;
}

export function AreaInspectionProvider({ children }: { children: React.ReactNode }) {
  const { current: mapRef } = useMap();
  const [activeLayers] = useActiveLayers();
  const [registered, setRegistered] = useState<ReadonlySet<AreaFigureId>>(() => new Set());
  const [raw, setRaw] = useState<AreaInspection | null>(null);

  const registerFill = useCallback((layer: AreaFigureId) => {
    setRegistered((current) => new Set(current).add(layer));
    return () =>
      setRegistered((current) => {
        const next = new Set(current);
        next.delete(layer);
        return next;
      });
  }, []);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map || registered.size === 0) return;
    const container = map.getCanvasContainer();
    const layerByFill = new Map([...registered].map((layer) => [fillLayerId(layer), layer]));
    let pointerType = "mouse";

    const inspectionAt = (event: MapMouseEvent): AreaInspection | null => {
      if (isOverMarker(event)) return null;
      const above = ABOVE_AREAS.filter((id) => map.getLayer(id));
      if (above.length > 0 && map.queryRenderedFeatures(event.point, { layers: above }).length > 0) return null;
      const fills = [...layerByFill.keys()].filter((id) => map.getLayer(id));
      if (fills.length === 0) return null;
      const units: AreaInspection["units"] = {};
      for (const feature of map.queryRenderedFeatures(event.point, { layers: fills })) {
        const layer = feature.layer ? layerByFill.get(feature.layer.id) : undefined;
        const locationId: unknown = feature.properties?.locationId;
        const name: unknown = feature.properties?.name;
        if (!layer || units[layer] || typeof locationId !== "string") continue;
        units[layer] = { locationId, name: typeof name === "string" ? name : "" };
      }
      if (Object.keys(units).length === 0) return null;
      return { lngLat: [event.lngLat.lng, event.lngLat.lat], units };
    };

    const onPointer = (event: PointerEvent) => {
      pointerType = event.pointerType;
    };
    const onMouseMove = (event: MapMouseEvent) => {
      if (pointerType !== "touch") setRaw(inspectionAt(event));
    };
    const onMouseOut = () => {
      if (pointerType !== "touch") setRaw(null);
    };
    const onClick = (event: MapMouseEvent) => {
      if (pointerType === "touch") setRaw(inspectionAt(event));
    };
    const onMoveStart = () => setRaw(null);

    container.addEventListener("pointerdown", onPointer, true);
    container.addEventListener("pointermove", onPointer, true);
    map.on("mousemove", onMouseMove);
    map.on("mouseout", onMouseOut);
    map.on("click", onClick);
    map.on("movestart", onMoveStart);
    return () => {
      container.removeEventListener("pointerdown", onPointer, true);
      container.removeEventListener("pointermove", onPointer, true);
      map.off("mousemove", onMouseMove);
      map.off("mouseout", onMouseOut);
      map.off("click", onClick);
      map.off("movestart", onMoveStart);
    };
  }, [mapRef, registered]);

  const inspection = useMemo(() => onlyRegistered(raw, registered), [raw, registered]);
  const value = useMemo(() => ({ inspection, registerFill }), [inspection, registerFill]);
  const rows = inspection ? inspectedRows(activeLayers.map((layer) => layer.id), inspection.units) : [];

  return (
    <AreaInspectionContext.Provider value={value}>
      {children}
      {inspection && rows.length > 0 && <ContextualTooltip inspection={inspection} rows={rows} />}
    </AreaInspectionContext.Provider>
  );
}

export function useAreaInspection(): AreaInspectionValue {
  const value = useContext(AreaInspectionContext);
  if (!value) throw new Error("useAreaInspection must be used inside AreaInspectionProvider");
  return value;
}
