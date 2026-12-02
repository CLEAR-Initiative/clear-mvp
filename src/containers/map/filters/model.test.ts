import { describe, expect, it } from "vitest";
import type { HierarchyLevel1 } from "~/components/disaster-type-picker";
import { filterEventTypes, filterPills, NO_FILTERS, resolveMapFilters, toggleCategory } from "./model";

const hierarchy: HierarchyLevel1[] = [
  {
    name: "natural hazard",
    groups: [
      { name: "flood", codes: ["fl", "ff"] },
      { name: "drought", codes: ["dr"] },
    ],
  },
  {
    name: "conflict",
    groups: [
      { name: "battles", codes: ["ba", "bg", "bo"] },
      { name: "riots", codes: ["rd", "ri"] },
    ],
  },
  { name: "famine", groups: [{ name: "famine", codes: ["fa"] }] },
];

describe("resolveMapFilters", () => {
  it("drops unknown and malformed keys", () => {
    expect(
      resolveMapFilters({ crisisTypes: ["weather::hail", "conflict::hail", "conflict", "conflict::riots"] }, hierarchy),
    ).toEqual({ filters: { crisisTypes: ["conflict::riots"] }, changed: true });
  });

  it("keeps valid filters unchanged", () => {
    const filters = { crisisTypes: ["conflict::riots", "famine::famine"] };
    expect(resolveMapFilters(filters, hierarchy)).toEqual({ filters, changed: false });
  });
});

describe("filterEventTypes", () => {
  it("expands picked types to event codes and gives undefined when nothing is picked", () => {
    const codes = filterEventTypes({ crisisTypes: ["conflict::riots", "famine::famine"] }, hierarchy);
    expect(codes?.sort()).toEqual(["fa", "rd", "ri"]);
    expect(filterEventTypes(NO_FILTERS, hierarchy)).toBeUndefined();
  });
});

describe("filterPills", () => {
  it("gives one pill for a fully picked category and one per type otherwise", () => {
    expect(
      filterPills(["conflict::battles", "conflict::riots", "natural hazard::flood", "famine::famine"], hierarchy),
    ).toEqual([
      { value: "natural hazard::flood", name: "flood", category: false },
      { value: "conflict", name: "conflict", category: true },
      { value: "famine", name: "famine", category: true },
    ]);
  });
});

describe("toggleCategory", () => {
  const conflict = hierarchy[1]!;

  it("completes a category that is none or some picked, and clears one that is all picked", () => {
    expect(toggleCategory([], conflict)).toEqual(["conflict::battles", "conflict::riots"]);
    expect(toggleCategory(["conflict::riots"], conflict)).toEqual(["conflict::riots", "conflict::battles"]);
    expect(toggleCategory(["conflict::battles", "conflict::riots", "famine::famine"], conflict)).toEqual([
      "famine::famine",
    ]);
  });
});
