import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedView } from "./model";
import { savedViewsKey } from "./storage";
import { InvalidNameError, useSavedViews } from "./use-saved-views";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const setup = () => renderHook(() => useSavedViews("u1"));

describe("useSavedViews", () => {
  it("puts a new view first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { result } = setup();

    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    await act(() => result.current.save("A", "place=global"));
    vi.setSystemTime(new Date("2026-12-01T10:01:00Z"));
    await act(() => result.current.save("B", "place=global"));
    vi.useRealTimers();

    expect(result.current.views.map((v) => v.name)).toEqual(["B", "A"]);
  });

  it("renames with a trimmed name, refreshes updatedAt and keeps the order", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { result } = setup();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    await act(() => result.current.save("A", "q=a"));
    vi.setSystemTime(new Date("2026-12-01T10:01:00Z"));
    const b = await act(() => result.current.save("B", "q=b"));

    vi.setSystemTime(new Date("2026-12-01T11:00:00Z"));
    await act(() => result.current.rename(result.current.views[1]!.id, "  Renamed  "));
    vi.useRealTimers();

    expect(result.current.views.map((v) => v.name)).toEqual(["B", "Renamed"]);
    expect(result.current.views[1]!.updatedAt).toBe("2026-12-01T11:00:00.000Z");
    expect(result.current.views[0]!.id).toBe(b.id);
  });

  it("rejects a blank name on save and rename and keeps the list unchanged", async () => {
    const { result } = setup();
    const saved = await act(() => result.current.save("A", "q=a"));

    await expect(result.current.save("   ", "q=b")).rejects.toBeInstanceOf(InvalidNameError);
    await expect(result.current.rename(saved.id, "")).rejects.toBeInstanceOf(InvalidNameError);

    expect(result.current.views.map((v) => v.name)).toEqual(["A"]);
  });

  it("removes a view", async () => {
    const { result } = setup();
    const saved = await act(() => result.current.save("A", "q=a"));

    await act(() => result.current.remove(saved.id));

    expect(result.current.views).toEqual([]);
  });

  it("leaves the list unchanged when the write fails", async () => {
    const { result } = setup();
    await act(() => result.current.save("A", "q=a"));
    const quota = new DOMException("full", "QuotaExceededError");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quota;
    });

    await expect(result.current.save("B", "q=b")).rejects.toBe(quota);

    expect(result.current.views.map((v) => v.name)).toEqual(["A"]);
  });

  it("shows a view saved in another tab", async () => {
    const { result } = setup();
    const other: SavedView = {
      id: "x",
      name: "From other tab",
      query: "q=x",
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    };
    const raw = JSON.stringify({ version: 1, views: [other] });
    localStorage.setItem(savedViewsKey("u1"), raw);

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: savedViewsKey("u1"), newValue: raw }));
    });

    await waitFor(() => expect(result.current.views).toEqual([other]));
  });
});
