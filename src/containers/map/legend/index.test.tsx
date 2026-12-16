import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { LegendProps } from "../layers/types";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: String }),
}));

vi.mock("../layers/registry", async () => {
  const { DetectionsLegend } = await import("../layers/detections/legend");
  return {
    LAYERS: {
      signals: { Legend: (props: LegendProps) => <DetectionsLegend kind="signal" {...props} /> },
      alerts: { Legend: () => null },
      "food-security": { Legend: () => null },
      displacement: { Legend: () => null },
      "health-facilities": { Legend: () => null },
      "education-facilities": { Legend: () => null },
    },
    isLayerId: (id: string) =>
      ["signals", "alerts", "food-security", "displacement", "health-facilities", "education-facilities"].includes(id),
  };
});

const { Legend } = await import("./index");
const { useActiveLayers } = await import("../hooks/use-active-layers");

function AddSignals() {
  const [, { setLayers }] = useActiveLayers();
  return (
    <button type="button" onClick={() => void setLayers([{ id: "signals", visibility: true, opacity: 1 }])}>
      add signals
    </button>
  );
}

afterEach(() => {
  cleanup();
});

describe("Legend", () => {
  it("keeps a hidden layer listed so it can be shown again", async () => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    render(
      <MantineProvider>
        <NuqsTestingAdapter
          searchParams={{ layers: JSON.stringify([{ id: "signals", visibility: false, opacity: 1 }]) }}
          onUrlUpdate={onUrlUpdate}
        >
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    expect(screen.getByText("mapV2.detectionLegend.severity")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "showLayer" }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const layers = JSON.parse(onUrlUpdate.mock.calls.at(-1)?.[0].searchParams.get("layers") ?? "null");
    expect(layers).toEqual([{ id: "signals", visibility: true, opacity: 1 }]);
  });

  it("lists severity from low to critical, with unknown last", () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter searchParams={{ layers: JSON.stringify([{ id: "signals", visibility: true, opacity: 1 }]) }}>
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    const scale = screen.getByRole("list", { name: "mapV2.detectionLegend.severity" });
    const steps = within(scale)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(steps).toEqual([
      "common.severities.low",
      "common.severities.medium",
      "common.severities.high",
      "common.severities.critical",
      "common.severities.unknown",
    ]);
  });

  it("closes only the opacity popover on Escape from its button", async () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter searchParams={{ layers: JSON.stringify([{ id: "signals", visibility: true, opacity: 1 }]) }}>
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    const opacityButton = screen.getByRole("button", { name: "opacity" });
    fireEvent.click(opacityButton);
    expect(await screen.findByRole("slider")).toBeInTheDocument();

    fireEvent.keyDown(opacityButton, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("slider")).not.toBeInTheDocument());
    expect(screen.getByText("mapV2.detectionLegend.severity")).toBeInTheDocument();
  });

  it("switches the density display in ?layers and writes nothing for the default", async () => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const lastLayers = () => JSON.parse(onUrlUpdate.mock.calls.at(-1)?.[0].searchParams.get("layers") ?? "null");
    render(
      <MantineProvider>
        <NuqsTestingAdapter
          searchParams={{ layers: JSON.stringify([{ id: "signals", visibility: true, opacity: 1 }]) }}
          onUrlUpdate={onUrlUpdate}
        >
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    expect(screen.getByText("mapV2.layers.signals.fewer").closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByText("mapV2.detectionLegend.high").closest('[aria-hidden="true"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "mapV2.detectionLegend.heatmap" }));
    await waitFor(() =>
      expect(lastLayers()).toEqual([{ id: "signals", visibility: true, opacity: 1, settings: { density: "heatmap" } }]),
    );
    expect(screen.getByText("mapV2.detectionLegend.high").closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByText("mapV2.layers.signals.fewer").closest('[aria-hidden="true"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "mapV2.detectionLegend.clusters" }));
    await waitFor(() => expect(lastLayers()).toStrictEqual([{ id: "signals", visibility: true, opacity: 1 }]));
  });
  it("on a phone, opens the sheet on its close button and gives focus back on Escape", async () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter searchParams={{ layers: JSON.stringify([{ id: "signals", visibility: true, opacity: 1 }]) }}>
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );
    const legendButton = screen.getByRole("button", { name: "controls.legend" });
    const sheet = screen.getByRole("region", { name: "controls.legend", hidden: true });
    expect(sheet).toHaveAttribute("inert");

    fireEvent.click(legendButton);
    const close = screen.getByRole("button", { name: "controls.closeLegend" });
    await waitFor(() => expect(close).toHaveFocus());
    expect(sheet).not.toHaveAttribute("inert");

    fireEvent.keyDown(close, { key: "Escape" });
    expect(sheet).toHaveAttribute("inert");
    expect(legendButton).toHaveFocus();
  });
  it("on a phone, keeps focus in the open sheet when a row is removed", async () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter
          searchParams={{
            layers: JSON.stringify([
              { id: "signals", visibility: true, opacity: 1 },
              { id: "alerts", visibility: true, opacity: 1 },
            ]),
          }}
        >
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    const close = screen.getByRole("button", { name: "controls.closeLegend" });
    await waitFor(() => expect(close).toHaveFocus());

    fireEvent.click(screen.getAllByRole("button", { name: "controls.removeLayer" })[0]);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "controls.removeLayer" })).toHaveLength(1));
    expect(screen.getByRole("region", { name: "controls.legend" })).not.toHaveAttribute("inert");
    expect(close).toHaveFocus();
  });

  it("on a phone, brings the sheet back closed after its last layer was removed", async () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter searchParams={{ layers: JSON.stringify([{ id: "signals", visibility: true, opacity: 1 }]) }}>
          <AddSignals />
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    fireEvent.click(screen.getByRole("button", { name: "controls.removeLayer" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "controls.legend" })).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "add signals" }));
    const legendButton = await screen.findByRole("button", { name: "controls.legend" });
    expect(legendButton).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "controls.legend", hidden: true })).toHaveAttribute("inert");
  });

  it("shows a reorder handle only on rows of a non-point band with two or more rows", () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter
          searchParams={{
            layers: JSON.stringify([
              { id: "alerts", visibility: true, opacity: 1 },
              { id: "health-facilities", visibility: true, opacity: 1 },
              { id: "education-facilities", visibility: true, opacity: 1 },
              { id: "food-security", visibility: true, opacity: 1 },
              { id: "displacement", visibility: true, opacity: 1 },
            ]),
          }}
        >
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    expect(screen.getAllByRole("button", { name: "controls.reorderLayer" })).toHaveLength(2);
  });

  it("moves an Area figure up with the keyboard and writes the new order to ?layers", async () => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    render(
      <MantineProvider>
        <NuqsTestingAdapter
          searchParams={{
            layers: JSON.stringify([
              { id: "alerts", visibility: true, opacity: 1 },
              { id: "food-security", visibility: true, opacity: 1 },
              { id: "displacement", visibility: true, opacity: 1 },
            ]),
          }}
          onUrlUpdate={onUrlUpdate}
        >
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    const handle = screen.getAllByRole("button", { name: "controls.reorderLayer" })[1];
    handle.focus();
    fireEvent.keyDown(handle, { key: " ", code: "Space", keyCode: 32 });
    fireEvent.keyDown(handle, { key: "ArrowUp", code: "ArrowUp", keyCode: 38 });
    fireEvent.keyDown(handle, { key: " ", code: "Space", keyCode: 32 });
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const layers = JSON.parse(onUrlUpdate.mock.calls.at(-1)?.[0].searchParams.get("layers") ?? "null");
    expect(layers.map((layer: { id: string }) => layer.id)).toEqual(["alerts", "displacement", "food-security"]);
  });

  it("cancels a keyboard drag on Escape and keeps the legend open", () => {
    render(
      <MantineProvider>
        <NuqsTestingAdapter
          searchParams={{
            layers: JSON.stringify([
              { id: "food-security", visibility: true, opacity: 1 },
              { id: "displacement", visibility: true, opacity: 1 },
            ]),
          }}
        >
          <Legend />
        </NuqsTestingAdapter>
      </MantineProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "controls.legend" }));
    const sheet = screen.getByRole("region", { name: "controls.legend" });
    const handle = screen.getAllByRole("button", { name: "controls.reorderLayer" })[1];
    handle.focus();
    fireEvent.keyDown(handle, { key: " ", code: "Space", keyCode: 32 });
    fireEvent.keyDown(handle, { key: "ArrowUp", code: "ArrowUp", keyCode: 38 });
    fireEvent.keyDown(handle, { key: "Escape", code: "Escape", keyCode: 27 });
    expect(sheet).not.toHaveAttribute("inert");
  });
});
