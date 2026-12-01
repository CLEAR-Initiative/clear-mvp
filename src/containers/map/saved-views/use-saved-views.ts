import { useCallback, useMemo, useSyncExternalStore } from "react";
import { normalizeViewName, sortNewestFirst, type SavedView } from "./model";
import { readSavedViews, savedViewsKey, writeSavedViews } from "./storage";

export class InvalidNameError extends Error {
  constructor() {
    super("A saved view name must be 1 to 80 characters");
    this.name = "InvalidNameError";
  }
}

export type SavedViewsStatus = "loading" | "ready";

const EMPTY: SavedView[] = [];
const listeners = new Set<() => void>();
const snapshots = new Map<string, { raw: string | null; views: SavedView[] }>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function snapshot(userId: string): SavedView[] {
  const key = savedViewsKey(userId);
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    raw = null;
  }
  const cached = snapshots.get(key);
  if (cached && cached.raw === raw) return cached.views;
  const views = sortNewestFirst(readSavedViews(userId));
  snapshots.set(key, { raw, views });
  return views;
}

function requireName(raw: string): string {
  const name = normalizeViewName(raw);
  if (name === null) throw new InvalidNameError();
  return name;
}

function requireUser(userId: string | undefined): string {
  if (!userId) throw new Error("Saved views are not ready");
  return userId;
}

export function useSavedViews(userId: string | undefined) {
  const getSnapshot = useCallback(() => (userId ? snapshot(userId) : EMPTY), [userId]);
  const views = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);

  const save = useCallback(
    async (name: string, query: string): Promise<SavedView> => {
      const user = requireUser(userId);
      const now = new Date().toISOString();
      const view: SavedView = { id: crypto.randomUUID(), name: requireName(name), query, createdAt: now, updatedAt: now };
      writeSavedViews(user, [view, ...readSavedViews(user)]);
      notify();
      return view;
    },
    [userId],
  );

  const rename = useCallback(
    async (id: string, name: string): Promise<void> => {
      const user = requireUser(userId);
      const next = requireName(name);
      const updatedAt = new Date().toISOString();
      writeSavedViews(
        user,
        readSavedViews(user).map((view) => (view.id === id ? { ...view, name: next, updatedAt } : view)),
      );
      notify();
    },
    [userId],
  );

  const remove = useCallback(
    async (id: string): Promise<void> => {
      const user = requireUser(userId);
      writeSavedViews(user, readSavedViews(user).filter((view) => view.id !== id));
      notify();
    },
    [userId],
  );

  const status: SavedViewsStatus = userId ? "ready" : "loading";

  return useMemo(() => ({ status, views, save, rename, remove }), [status, views, save, rename, remove]);
}
