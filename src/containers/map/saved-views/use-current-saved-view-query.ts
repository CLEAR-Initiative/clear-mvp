import { useQueryStates } from "nuqs";
import { useMemo } from "react";
import { useMapPlace } from "../hooks/use-map-place";
import { GLOBAL_PARAM, placeLocationId } from "../place/model";
import { canonicalQuery, savedViewParsers } from "./query";

export function useCurrentSavedViewQuery(): string | null {
  const [state] = useQueryStates(savedViewParsers);
  const { status, place } = useMapPlace();
  const placeParam = placeLocationId(place) ?? GLOBAL_PARAM;
  return useMemo(
    () => (status === "ready" ? canonicalQuery({ ...state, place: placeParam }) : null),
    [status, state, placeParam],
  );
}
