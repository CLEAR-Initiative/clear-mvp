import type { MapPlace } from "../place/model";

export const BOUNDARY_LEVELS = ["country", "state", "districts"] as const;

export type BoundaryLevel = (typeof BOUNDARY_LEVELS)[number];

export const DEFAULT_BOUNDARY_LEVEL: BoundaryLevel = "state";

export const ADMIN_LEVEL: Record<BoundaryLevel, 0 | 1 | 2> = { country: 0, state: 1, districts: 2 };

export type BoundaryLine = { widthAtZoom0: number; widthAtZoom16: number; opacity: number };

export const BOUNDARY_LINE: Record<BoundaryLevel, BoundaryLine> = {
  country: { widthAtZoom0: 2.5, widthAtZoom16: 2.5, opacity: 0.8 },
  state: { widthAtZoom0: 1, widthAtZoom16: 8, opacity: 1 },
  districts: { widthAtZoom0: 1, widthAtZoom16: 6, opacity: 1 },
};

export type BoundaryRequest =
  | { level: 0 | 1 | 2; countryId: string }
  | { level: 0 | 1 | 2; countryIds: string[] }
  | { level: 0 | 1 | 2; stateId: string };

export type BoundaryScope = {
  scopeReady: boolean;
  countries: readonly { id: string }[];
};

/** `null` means no request: without a scope clear-api returns every location in the system. */
export function boundaryRequest(level: BoundaryLevel, scope: BoundaryScope, place: MapPlace): BoundaryRequest | null {
  if (place.kind === "country") return { level: ADMIN_LEVEL[level], countryId: place.id };
  if (place.kind === "state") return { level: ADMIN_LEVEL[level], stateId: place.id };
  if (!scope.scopeReady || scope.countries.length === 0) return null;
  return { level: ADMIN_LEVEL[level], countryIds: scope.countries.map((c) => c.id) };
}
