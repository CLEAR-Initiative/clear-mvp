"use client";

import type { ExpressionSpecification } from "mapbox-gl";
import { Layer, Source } from "react-map-gl/mapbox";
import { useWorkingCountry } from "~/providers/working-country-provider";
import type { BasemapId } from "../constants";
import { useMapPlace } from "../hooks/use-map-place";
import { useMapSettings } from "../hooks/use-map-settings";
import { useThemeColors } from "../hooks/use-theme-color";
import { BOUNDARIES_TOP_ID } from "../layer-manager/order";
import { BOUNDARY_LINE, type BoundaryLine } from "./model";
import { useAdminBoundaries } from "./use-admin-boundaries";

const BOUNDARY_TOKENS = {
  country: "--map-boundary-country",
  state: "--map-boundary-state",
  districts: "--map-boundary-districts",
  halo: "--map-boundary-halo",
} as const;

const HALO_EXTRA_WIDTH = 2;

function lineWidth(line: BoundaryLine, extra = 0): ExpressionSpecification {
  return ["interpolate", ["exponential", 1.5], ["zoom"], 0, line.widthAtZoom0 + extra, 16, line.widthAtZoom16 + extra];
}

const SOURCE_ID = "map-v2-boundaries";
const LINE_ID = "map-v2-boundaries-line";
const HALO_ID = "map-v2-boundaries-halo";

type AdminBoundariesProps = {
  basemap: BasemapId;
};

export function AdminBoundaries({ basemap }: AdminBoundariesProps) {
  const [{ boundaries: level }] = useMapSettings();
  const scope = useWorkingCountry();
  const { status, place } = useMapPlace();
  const colors = useThemeColors(BOUNDARY_TOKENS);
  const data = useAdminBoundaries(level, scope, status === "loading" ? null : place);

  if (!data) return null;

  const line = BOUNDARY_LINE[level];

  return (
    <Source id={SOURCE_ID} type="geojson" data={data}>
      <Layer
        id={LINE_ID}
        type="line"
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{ "line-color": colors[level], "line-width": lineWidth(line), "line-opacity": line.opacity }}
        beforeId={BOUNDARIES_TOP_ID}
      />
      {basemap === "satellite" && (
        <Layer
          id={HALO_ID}
          type="line"
          layout={{ "line-join": "round", "line-cap": "round" }}
          paint={{ "line-color": colors.halo, "line-width": lineWidth(line, HALO_EXTRA_WIDTH) }}
          beforeId={LINE_ID}
        />
      )}
    </Source>
  );
}
