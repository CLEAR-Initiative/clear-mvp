import { expandSelectionsToCodes, type HierarchyLevel1 } from "~/components/disaster-type-picker";

export type MapFilters = { crisisTypes: string[] };

export const NO_FILTERS: MapFilters = { crisisTypes: [] };

export function crisisTypeKey(category: string, crisisType: string): string {
  return `${category}::${crisisType}`;
}

export function parseCrisisTypeKey(key: string): { category: string; crisisType: string } | null {
  const [category, crisisType, ...rest] = key.split("::");
  return category && crisisType && rest.length === 0 ? { category, crisisType } : null;
}

export function hasCrisisTypes(category: HierarchyLevel1): boolean {
  return category.groups.length > 1;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function resolveMapFilters(
  raw: MapFilters,
  hierarchy: readonly HierarchyLevel1[],
): { filters: MapFilters; changed: boolean } {
  const known = raw.crisisTypes.filter((key) => {
    const parsed = parseCrisisTypeKey(key);
    if (!parsed) return false;
    const category = hierarchy.find((l1) => l1.name === parsed.category);
    return category?.groups.some((g) => g.name === parsed.crisisType) ?? false;
  });
  const crisisTypes = [...new Set(known)];
  return { filters: { crisisTypes }, changed: !sameList(crisisTypes, raw.crisisTypes) };
}

export function filterEventTypes(filters: MapFilters, hierarchy: readonly HierarchyLevel1[]): string[] | undefined {
  if (filters.crisisTypes.length === 0) return undefined;
  return expandSelectionsToCodes(filters.crisisTypes, hierarchy);
}

export type CategoryState = "all" | "some" | "none";

function categoryKeys(category: HierarchyLevel1): string[] {
  return category.groups.map((g) => crisisTypeKey(category.name, g.name));
}

export function categoryState(category: HierarchyLevel1, crisisTypes: readonly string[]): CategoryState {
  const keys = categoryKeys(category);
  const picked = keys.filter((key) => crisisTypes.includes(key)).length;
  if (picked === 0) return "none";
  return picked === keys.length ? "all" : "some";
}

export function toggleCategory(crisisTypes: readonly string[], category: HierarchyLevel1): string[] {
  const keys = categoryKeys(category);
  if (categoryState(category, crisisTypes) === "all") return crisisTypes.filter((key) => !keys.includes(key));
  return [...crisisTypes, ...keys.filter((key) => !crisisTypes.includes(key))];
}

export function removeCategory(crisisTypes: readonly string[], categoryName: string): string[] {
  return crisisTypes.filter((key) => parseCrisisTypeKey(key)?.category !== categoryName);
}

export type FilterPill = { value: string; name: string; category: boolean };

export function filterPills(crisisTypes: readonly string[], hierarchy: readonly HierarchyLevel1[]): FilterPill[] {
  return hierarchy.flatMap((category): FilterPill[] => {
    if (categoryState(category, crisisTypes) === "all") {
      return [{ value: category.name, name: category.name, category: true }];
    }
    return category.groups.flatMap((g) => {
      const value = crisisTypeKey(category.name, g.name);
      return crisisTypes.includes(value) ? [{ value, name: g.name, category: false }] : [];
    });
  });
}

export function sentenceCase(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
