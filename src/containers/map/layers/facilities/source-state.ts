import { useSyncExternalStore } from "react";
import type { PointLayerId } from "~/lib/contextual-layers";

type FacilitySourceState = { error: boolean; attempt: number };

const INITIAL: FacilitySourceState = { error: false, attempt: 0 };
const states = new Map<PointLayerId, FacilitySourceState>();
const listeners = new Set<() => void>();

function read(id: PointLayerId): FacilitySourceState {
  return states.get(id) ?? INITIAL;
}

function write(id: PointLayerId, next: FacilitySourceState) {
  states.set(id, next);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function hasFacilityError(id: PointLayerId): boolean {
  return read(id).error;
}

export function setFacilityError(id: PointLayerId, error: boolean) {
  const current = read(id);
  if (current.error !== error) write(id, { ...current, error });
}

export function retryFacility(id: PointLayerId) {
  write(id, { error: false, attempt: read(id).attempt + 1 });
}

export function useFacilitySource(id: PointLayerId): FacilitySourceState {
  return useSyncExternalStore(
    subscribe,
    () => read(id),
    () => INITIAL,
  );
}
