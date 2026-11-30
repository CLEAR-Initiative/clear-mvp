import { useCallback, useEffect, useMemo } from "react";
import { parseAsArrayOf, parseAsString, useQueryStates } from "nuqs";
import type { HierarchyLevel1 } from "~/components/disaster-type-picker";
import { reportHandledError } from "~/lib/report-handled-error";
import { api } from "~/trpc/react";
import { filterEventTypes, NO_FILTERS, resolveMapFilters, type MapFilters } from "../filters/model";

export type MapFiltersStatus = "loading" | "ready" | "error";

const EMPTY_HIERARCHY: HierarchyLevel1[] = [];

const filterParams = { crisisType: parseAsArrayOf(parseAsString).withDefault([]) };

export function useMapFilters() {
  const [params, setParams] = useQueryStates(filterParams, { history: "replace" });
  const hierarchyQuery = api.alerts.getDisasterTypeHierarchy.useQuery(undefined, {
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const hierarchy = hierarchyQuery.data ?? EMPTY_HIERARCHY;

  const status: MapFiltersStatus = hierarchyQuery.isError ? "error" : hierarchyQuery.isPending ? "loading" : "ready";

  const raw = useMemo<MapFilters>(() => ({ crisisTypes: params.crisisType }), [params.crisisType]);
  const resolved = useMemo(
    () => (status === "ready" ? resolveMapFilters(raw, hierarchy) : null),
    [status, raw, hierarchy],
  );

  const filters: MapFilters = resolved ? resolved.filters : status === "error" ? NO_FILTERS : raw;
  const eventTypes = useMemo(
    () => (resolved ? filterEventTypes(resolved.filters, hierarchy) : undefined),
    [resolved, hierarchy],
  );
  const held = status === "loading" && raw.crisisTypes.length > 0;

  const changed = resolved?.changed ?? false;
  const resolvedFilters = resolved?.filters;
  useEffect(() => {
    if (changed && resolvedFilters) void setParams({ crisisType: resolvedFilters.crisisTypes });
  }, [changed, resolvedFilters, setParams]);

  useEffect(() => {
    if (hierarchyQuery.error) {
      reportHandledError(hierarchyQuery.error, { feature: "map-v2-filters", stage: "hierarchy" });
    }
  }, [hierarchyQuery.error]);

  const setCrisisTypes = useCallback(
    (crisisTypes: string[]) => {
      void setParams({ crisisType: crisisTypes });
    },
    [setParams],
  );

  return { status, hierarchy, filters, eventTypes, held, setCrisisTypes };
}
