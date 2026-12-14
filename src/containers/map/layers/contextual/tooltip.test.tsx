import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import type { ContextualLayerId } from "~/lib/contextual-layers";
import type { RouterOutputs } from "~/trpc/react";
import { ContextualTooltip } from "./tooltip";

vi.mock("react-map-gl/mapbox", () => ({
  Popup: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

afterEach(cleanup);

type Unit = RouterOutputs["contextual"]["values"]["units"][number];

const inspected = { locationId: "u1", name: "Khartoum", lngLat: [32.5, 15.6] as [number, number] };

function renderTooltip(layer: ContextualLayerId, unit: Unit) {
  return render(
    <MantineProvider>
      <NextIntlClientProvider locale="en" messages={enMessages} timeZone="UTC">
        <ContextualTooltip layer={layer} inspected={inspected} unit={unit} summaryPeriod={null} />
      </NextIntlClientProvider>
    </MantineProvider>,
  );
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
});
