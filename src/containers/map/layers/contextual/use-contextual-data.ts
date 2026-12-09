import { useMemo } from "react";
import { skipToken } from "@tanstack/react-query";
import type { ContextualLayerId } from "~/lib/contextual-layers";
import { useWorkingCountry } from "~/providers/working-country-provider";
import { api } from "~/trpc/react";
import { boundaryRequest, type BoundaryLevel } from "../../boundaries/model";
import { useMapPlace } from "../../hooks/use-map-place";
import { toUnitFeatures } from "./features";

const SIX_HOURS = 6 * 60 * 60 * 1000;

const BOUNDARY_LEVEL: Record<1 | 2, BoundaryLevel> = { 1: "state", 2: "districts" };

export type ContextualStatus = "global" | "loading" | "error" | "no-data" | "ready";

export function useContextualData(id: ContextualLayerId) {
  const scope = useWorkingCountry();
  const { status: placeStatus, place } = useMapPlace();
  const placeInput = placeStatus === "loading" || place.kind === "global" ? null : { kind: place.kind, id: place.id };

  const values = api.contextual.values.useQuery(placeInput ? { id, place: placeInput } : skipToken, {
    staleTime: SIX_HOURS,
    refetchOnWindowFocus: false,
  });

  const level = values.data ? BOUNDARY_LEVEL[values.data.level ?? 1] : null;
  const request = level && placeInput ? boundaryRequest(level, scope, place) : null;
  const boundaries = api.locations.getAdminBoundaries.useQuery(request ?? skipToken, {
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const unitsById = useMemo(
    () => new Map(values.data?.units.map((unit) => [unit.locationId, unit])),
    [values.data],
  );

  const features = useMemo(
    () => (boundaries.data && values.data ? toUnitFeatures(id, boundaries.data, values.data.units) : undefined),
    [id, boundaries.data, values.data],
  );

  let status: ContextualStatus;
  if (place.kind === "global" && placeStatus !== "loading") status = "global";
  else if (values.isError || boundaries.isError) status = "error";
  else if (!features || !values.data) status = "loading";
  else status = values.data.units.some((unit) => unit.value != null) ? "ready" : "no-data";

  const refetch = () => {
    if (values.isError) void values.refetch();
    if (boundaries.isError) void boundaries.refetch();
  };

  return {
    status,
    place,
    values: values.data,
    unitsById,
    features,
    valuesError: values.error,
    boundariesError: boundaries.error,
    refetch,
  };
}
