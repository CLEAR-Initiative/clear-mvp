import { isSavedView, type SavedView } from "./model";

const STORAGE_VERSION = 1;

export function savedViewsKey(userId: string): string {
  return `clear:saved-views:${userId}`;
}

export function readSavedViews(userId: string): SavedView[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(savedViewsKey(userId));
    if (!raw) return [];
    const blob = JSON.parse(raw) as { version?: unknown; views?: unknown };
    if (blob?.version !== STORAGE_VERSION || !Array.isArray(blob.views)) return [];
    return blob.views.filter(isSavedView);
  } catch {
    return [];
  }
}

export function writeSavedViews(userId: string, views: SavedView[]): void {
  localStorage.setItem(savedViewsKey(userId), JSON.stringify({ version: STORAGE_VERSION, views }));
}
