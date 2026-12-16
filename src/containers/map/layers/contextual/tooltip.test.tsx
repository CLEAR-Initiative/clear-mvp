import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import type { AreaFigureId } from "~/lib/contextual-layers";
import type { RouterOutputs } from "~/trpc/react";
import type { AreaInspection, InspectedUnit } from "./inspection";
import { ContextualTooltip } from "./tooltip";

type Unit = RouterOutputs["contextual"]["values"]["units"][number];

const unitsByLayer = vi.hoisted(() => new Map<string, Map<string, unknown>>());

vi.mock("react-map-gl/mapbox", () => ({
  Popup: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("./use-contextual-data", () => ({
  useContextualData: (layer: string) => ({ unitsById: unitsByLayer.get(layer) ?? new Map(), values: { period: null } }),
}));

afterEach(() => {
  cleanup();
  unitsByLayer.clear();
});

function renderRows(rows: { layer: AreaFigureId; inspected: InspectedUnit; unit: Unit }[]) {
  for (const row of rows) unitsByLayer.set(row.layer, new Map([[row.unit.locationId, row.unit]]));
  const inspection: AreaInspection = {
    lngLat: [32.5, 15.6],
    units: Object.fromEntries(rows.map((row) => [row.layer, row.inspected])),
  };
  return render(
    <MantineProvider>
      <NextIntlClientProvider locale="en" messages={enMessages} timeZone="UTC">
        <ContextualTooltip inspection={inspection} rows={rows.map((row) => row.layer)} />
      </NextIntlClientProvider>
    </MantineProvider>,
  );
}

function renderTooltip(layer: AreaFigureId, unit: Unit) {
  return renderRows([{ layer, inspected: { locationId: unit.locationId, name: "Khartoum" }, unit }]);
}

describe("ContextualTooltip", () => {
  it("lists every 3W sector in the order given, with its count", () => {
    const sectors = Array.from({ length: 12 }, (_, i) => ({ name: `Sector ${i + 1}`, orgCount: 20 - i }));
    renderTooltip("presence", {
      locationId: "u1",
      value: 25,
      extras: { sectors },
      period: null,
    });
    const labels = screen
      .getAllByText(/^Sector \d+$/)
      .map((el) => el.textContent);
    expect(labels).toEqual(sectors.map((s) => s.name));
    expect(screen.getByText("Sector 1").parentElement).toHaveTextContent("20");
  });

  it("renders the value number in bold", () => {
    renderTooltip("poverty", {
      locationId: "u1",
      value: 0.123,
      extras: {},
      period: null,
    });
    expect(screen.getByText("0.123").tagName).toBe("STRONG");
  });

  it("shows MPI ratios given as 0–100 as percentages", () => {
    renderTooltip("poverty", { locationId: "u1", value: 0.123, extras: { headcountRatio: 45, inSeverePoverty: 21 }, period: null });
    expect(screen.getByText("Poor").parentElement).toHaveTextContent("45%");
    expect(screen.getByText("Severe poverty").parentElement).toHaveTextContent(
      "21%",
    );
  });

  it("shows the No data swatch and no extras when the value is null", () => {
    const { container } = renderTooltip("food-security", { locationId: "u1", value: null, extras: { populationInPhase: 1000 }, period: null });
    expect(screen.getByText("No data")).toBeInTheDocument();
    expect(container.querySelector('[data-class="no-data"]')).not.toBeNull();
    expect(screen.queryByText("People in phase 3+")).toBeNull();
  });

  it("lists one row per Area figure in order, with No data and the row's own unit name", () => {
    renderRows([
      {
        layer: "food-security",
        inspected: { locationId: "s1", name: "Kassala" },
        unit: { locationId: "s1", value: null, extras: {}, period: null },
      },
      {
        layer: "displacement",
        inspected: { locationId: "d7", name: "Kassala North" },
        unit: { locationId: "d7", value: 48200, extras: {}, period: null },
      },
    ]);
    const titles = screen
      .getAllByText(/^(Food insecurity \(IPC phase 3\+\)|Displacement \(IOM DTM\))$/)
      .map((el) => el.textContent);
    expect(titles).toEqual(["Food insecurity (IPC phase 3+)", "Displacement (IOM DTM)"]);
    expect(screen.getByText("No data")).toBeInTheDocument();
    expect(screen.getByText("Kassala")).toBeInTheDocument();
    expect(screen.getByText("Kassala North")).toBeInTheDocument();
  });
});
