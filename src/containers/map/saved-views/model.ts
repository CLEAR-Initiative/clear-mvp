export type SavedView = { id: string; name: string; query: string; createdAt: string; updatedAt: string };

export const MAX_VIEW_NAME_LENGTH = 80;

export function normalizeViewName(raw: string): string | null {
  const name = raw.trim();
  if (name.length === 0 || name.length > MAX_VIEW_NAME_LENGTH) return null;
  return name;
}

export function sortNewestFirst(views: SavedView[]): SavedView[] {
  return [...views].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function isSavedView(value: unknown): value is SavedView {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (["id", "name", "query", "createdAt", "updatedAt"] as const).every((key) => typeof record[key] === "string");
}
