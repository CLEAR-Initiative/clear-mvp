import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const handlers = new Map<string, (event: unknown) => void>();
const container = document.createElement("div");
const fakeMap = {
  getCanvasContainer: () => container,
  getLayer: () => ({}),
  queryRenderedFeatures: (_point: unknown, options: { layers: string[] }) =>
    options.layers.includes("food-security-fill")
      ? [{ layer: { id: "food-security-fill" }, properties: { locationId: "u1", name: "Kassala" } }]
      : [],
  on: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
  off: (type: string) => handlers.delete(type),
};

vi.mock("react-map-gl/mapbox", () => ({ useMap: () => ({ current: { getMap: () => fakeMap } }) }));
vi.mock("./tooltip", () => ({ ContextualTooltip: () => <p>area tooltip</p> }));

const { AreaInspectionProvider, inspectedRows, useAreaInspection } = await import("./inspection");

afterEach(() => {
  cleanup();
  handlers.clear();
});

describe("inspectedRows", () => {
  it("follows legend order and drops layers with no unit under the pointer", () => {
    const units = { displacement: { locationId: "d1", name: "Kassala" }, poverty: { locationId: "p1", name: "Kassala" } };
    expect(inspectedRows(["alerts", "poverty", "food-security", "displacement"], units)).toEqual(["poverty", "displacement"]);
  });
});

function Fill() {
  const { registerFill } = useAreaInspection();
  useEffect(() => registerFill("food-security"), [registerFill]);
  return null;
}

function renderWithFill(shown: boolean) {
  return (
    <NuqsTestingAdapter searchParams={{ layers: JSON.stringify([{ id: "food-security", visibility: true, opacity: 1 }]) }}>
      <AreaInspectionProvider>{shown && <Fill />}</AreaInspectionProvider>
    </NuqsTestingAdapter>
  );
}

function tapUnit() {
  const pointerDown = new Event("pointerdown");
  Object.defineProperty(pointerDown, "pointerType", { value: "touch" });
  container.dispatchEvent(pointerDown);
  act(() => handlers.get("click")?.({ point: [0, 0], lngLat: { lng: 1, lat: 2 }, originalEvent: { target: container } }));
}

describe("AreaInspectionProvider", () => {
  it("does not bring back an old tap's tooltip when an Area figure is hidden and shown again", () => {
    const { rerender } = render(renderWithFill(true));
    tapUnit();
    expect(screen.getByText("area tooltip")).toBeInTheDocument();

    rerender(renderWithFill(false));
    expect(screen.queryByText("area tooltip")).not.toBeInTheDocument();

    rerender(renderWithFill(true));
    expect(screen.queryByText("area tooltip")).not.toBeInTheDocument();
  });
});
