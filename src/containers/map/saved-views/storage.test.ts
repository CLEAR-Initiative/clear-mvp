import { afterEach, describe, expect, it } from "vitest";
import { normalizeViewName, type SavedView } from "./model";
import { readSavedViews, savedViewsKey, writeSavedViews } from "./storage";

const view = (id: string): SavedView => ({
  id,
  name: `View ${id}`,
  query: "place=global",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

afterEach(() => localStorage.clear());

describe("saved views storage", () => {
  it("keeps one list per user", () => {
    writeSavedViews("u1", [view("a")]);

    expect(readSavedViews("u1")).toEqual([view("a")]);
    expect(readSavedViews("u2")).toEqual([]);
  });

  it.each([
    ["malformed JSON", "{"],
    ["an unknown version", JSON.stringify({ version: 2, views: [view("a")] })],
    ["a blob without views", JSON.stringify({ version: 1 })],
  ])("returns an empty list for %s", (_label, raw) => {
    localStorage.setItem(savedViewsKey("u1"), raw);

    expect(readSavedViews("u1")).toEqual([]);
  });

  it("drops records missing a field", () => {
    const { query: _query, ...broken } = view("b");
    localStorage.setItem(savedViewsKey("u1"), JSON.stringify({ version: 1, views: [view("a"), broken] }));

    expect(readSavedViews("u1")).toEqual([view("a")]);
  });
});

describe("normalizeViewName", () => {
  it("trims the name", () => expect(normalizeViewName("  Sudan  ")).toBe("Sudan"));
  it("rejects a blank name", () => expect(normalizeViewName("   ")).toBeNull());
  it("keeps 80 characters", () => expect(normalizeViewName("a".repeat(80))).toBe("a".repeat(80)));
  it("rejects 81 characters", () => expect(normalizeViewName("a".repeat(81))).toBeNull());
});
