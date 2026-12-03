import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import type { MapPlace } from "~/containers/map/place/model";

let searchParams = new URLSearchParams();
const setView = vi.fn();
const fetchLocation = vi.fn();

vi.mock("next/navigation", () => ({ useSearchParams: () => searchParams }));
vi.mock("~/containers/map/hooks/use-map-view", () => ({ useMapView: () => ({ setView }) }));
vi.mock("~/trpc/react", () => ({
  api: { useUtils: () => ({ locations: { getById: { fetch: fetchLocation } } }) },
}));

const { usePlaceFit } = await import("./use-place-fit");

const sudan: MapPlace = { kind: "country", id: "sdn", name: "Sudan" };
const chad: MapPlace = { kind: "country", id: "tcd", name: "Chad" };

function renderAt(place: MapPlace) {
  return renderHook(({ place }: { place: MapPlace }) => usePlaceFit("ready", place), {
    initialProps: { place },
  });
}

beforeEach(() => {
  setView.mockReset();
  fetchLocation.mockReset().mockResolvedValue(null);
  searchParams = new URLSearchParams("place=sdn&center=30,15&zoom=5");
});

describe("usePlaceFit", () => {
  it("fits to the new place when only the place changes", () => {
    const { rerender } = renderAt(sudan);
    searchParams = new URLSearchParams("place=tcd&center=30,15&zoom=5");
    rerender({ place: chad });
    expect(fetchLocation).toHaveBeenCalledWith({ id: "tcd" });
  });

  it("keeps the URL camera when the place and the camera change together", () => {
    const { rerender } = renderAt(sudan);
    searchParams = new URLSearchParams("place=tcd&center=19,15&zoom=6");
    rerender({ place: chad });
    searchParams = new URLSearchParams("place=global&center=0,20&zoom=2");
    rerender({ place: { kind: "global" } });
    expect(fetchLocation).not.toHaveBeenCalled();
    expect(setView).not.toHaveBeenCalled();
  });

  it("drops the last fit when a place arrives with its own camera, so the same place can fit again", async () => {
    fetchLocation.mockResolvedValue({
      geometry: { type: "Polygon", coordinates: [[[14, 8], [24, 8], [24, 23], [14, 23], [14, 8]]] },
    });
    const { result, rerender } = renderAt(sudan);
    searchParams = new URLSearchParams("place=tcd&center=30,15&zoom=5");
    rerender({ place: chad });
    await waitFor(() => expect(result.current?.key).toBe("tcd"));
    searchParams = new URLSearchParams("place=sdn&center=30,15&zoom=6");
    rerender({ place: sudan });
    expect(result.current).toBeNull();
  });
});
