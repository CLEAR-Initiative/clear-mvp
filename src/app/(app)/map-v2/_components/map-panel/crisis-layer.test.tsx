import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { usePanelSelection } from "../use-panel-selection";

vi.mock("next-intl", () => ({
  useTranslations: (namespace?: string) => (key: string) => (namespace === "common" ? `common.${key}` : key),
}));

const MOCK_IDS = ["alerts", "events", "signals", "roads"];
vi.mock("~/containers/map/layers/registry", () => ({
  LAYERS: Object.fromEntries(MOCK_IDS.map((id) => [id, {}])),
  isLayerId: (id: string) => MOCK_IDS.includes(id),
}));

const hierarchy = [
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
vi.mock("~/trpc/react", () => ({
  api: {
    alerts: {
      getDisasterTypeHierarchy: {
        useQuery: () => ({ data: hierarchy, isPending: false, isError: false, error: null }),
      },
    },
  },
}));

const { CrisisLayer } = await import("./crisis-layer");

// jsdom has no scrollIntoView, and the open Combobox dropdown calls it.
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  cleanup();
});

type Layer = { id: string; visibility: boolean; opacity: number };
const layer = (id: string, visibility = true): Layer => ({ id, visibility, opacity: 1 });

function Harness({ onLevelChange }: { onLevelChange: () => void }) {
  const { clear } = usePanelSelection();
  return (
    <CrisisLayer
      onLevelChange={() => {
        onLevelChange();
        clear();
      }}
      onFilterChange={clear}
    />
  );
}

function renderSection(searchParams: Record<string, string>) {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const onLevelChange = vi.fn();
  render(
    <MantineProvider>
      <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
        <Harness onLevelChange={onLevelChange} />
      </NuqsTestingAdapter>
    </MantineProvider>,
  );
  const lastParams = () => onUrlUpdate.mock.calls.at(-1)?.[0].searchParams;
  const lastLayers = (): Layer[] => JSON.parse(lastParams()?.get("layers") ?? "null") as Layer[];
  return { onUrlUpdate, onLevelChange, lastParams, lastLayers };
}

async function pick(option: string) {
  fireEvent.click(screen.getByPlaceholderText("panel.crisisLayer.placeholder"));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

const detectionIds = (layers: Layer[]) => layers.map((item) => item.id).filter((id) => id !== "roads");

describe("CrisisLayer", () => {
  it("swaps the detection layer, keeps other layers and clears the selection", async () => {
    const { onUrlUpdate, onLevelChange, lastParams, lastLayers } = renderSection({
      layers: JSON.stringify([layer("alerts"), layer("roads")]),
      detail: "alert:a1",
      stack: "alert:10,20",
    });

    await pick("layers.events.title");

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    await waitFor(() => expect(lastParams()?.has("detail")).toBe(false));
    expect(lastLayers()).toEqual([layer("events"), layer("roads")]);
    expect(lastParams()?.has("stack")).toBe(false);
    expect(onLevelChange).toHaveBeenCalledTimes(1);
  });

  it("removes every detection layer from a hand-edited URL with two", async () => {
    const { onUrlUpdate, lastLayers } = renderSection({
      layers: JSON.stringify([layer("alerts"), layer("signals")]),
    });

    await pick("layers.events.title");

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(detectionIds(lastLayers())).toEqual(["events"]);
  });

  it("clears the level with ×", async () => {
    const { onUrlUpdate, lastLayers } = renderSection({ layers: JSON.stringify([layer("alerts")]) });

    fireEvent.click(screen.getByRole("button", { name: "panel.crisisLayer.clear" }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(lastLayers()).toEqual([]);
    expect(screen.getByPlaceholderText("panel.crisisLayer.placeholder")).toHaveValue("");
  });

  it("moves focus to the level input after ×", async () => {
    renderSection({ layers: JSON.stringify([layer("alerts")]) });

    fireEvent.click(screen.getByRole("button", { name: "panel.crisisLayer.clear" }));

    const input = screen.getByPlaceholderText("panel.crisisLayer.placeholder");
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("removes the detection layer and its count with the Disasters toggle", async () => {
    const { onUrlUpdate, lastLayers } = renderSection({ layers: JSON.stringify([layer("alerts"), layer("roads")]) });
    expect(screen.getByText("panel.crisisLayer.activeCount")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "panel.crisisLayer.showDisasters" }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(lastLayers()).toEqual([layer("roads")]);
    await waitFor(() => expect(screen.queryByText("panel.crisisLayer.activeCount")).not.toBeInTheDocument());
  });

  it("brings back the last level when the toggle turns on again", async () => {
    const { lastLayers } = renderSection({ layers: JSON.stringify([layer("events")]) });
    const toggle = screen.getByRole("switch", { name: "panel.crisisLayer.showDisasters" });

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    fireEvent.click(toggle);

    await waitFor(() => expect(detectionIds(lastLayers())).toEqual(["events"]));
  });

  it("shows the new level when one is picked while the layer is hidden", async () => {
    const { onUrlUpdate, lastLayers } = renderSection({ layers: JSON.stringify([layer("alerts", false)]) });

    await pick("layers.events.title");

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(lastLayers()).toEqual([layer("events")]);
  });

  it("keeps opacity and density display when the level changes", async () => {
    const alerts = { id: "alerts", visibility: false, opacity: 0.5, settings: { density: "heatmap" } };
    const { onUrlUpdate, lastLayers } = renderSection({ layers: JSON.stringify([alerts]) });

    await pick("layers.events.title");

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(lastLayers()).toEqual([{ id: "events", visibility: true, opacity: 0.5, settings: { density: "heatmap" } }]);
  });

  it("adds alerts when the toggle turns on with no level", async () => {
    const { onUrlUpdate, lastLayers } = renderSection({ layers: JSON.stringify([]) });

    fireEvent.click(screen.getByRole("switch", { name: "panel.crisisLayer.showDisasters" }));

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(detectionIds(lastLayers())).toEqual(["alerts"]);
  });

  it("adds a crisis type and keeps the dropdown open", async () => {
    const { lastParams } = renderSection({ layers: JSON.stringify([layer("events")]) });

    fireEvent.click(screen.getByRole("button", { name: "panel.crisisLayer.allCrisisTypes" }));
    fireEvent.click(await screen.findByRole("option", { name: "Riots" }));

    await waitFor(() => expect(lastParams()?.get("crisisType")).toBe("conflict::riots"));
    expect(screen.getByRole("button", { name: "panel.crisisLayer.crisisTypeLabel" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("removes every type of a category with its pill and keeps focus on the filter", async () => {
    const { lastParams } = renderSection({
      layers: JSON.stringify([layer("events")]),
      crisisType: "natural hazard::flood",
      severity: "all",
    });

    fireEvent.click(screen.getByRole("button", { name: "panel.crisisLayer.crisisTypeLabel" }));
    fireEvent.click(await screen.findByRole("option", { name: "Conflict" }));
    await waitFor(() =>
      expect(lastParams()?.get("crisisType")).toBe("natural hazard::flood,conflict::battles,conflict::riots"),
    );

    const removeConflict = screen.getAllByRole("button", { name: "panel.crisisLayer.removeFilter" }).at(-1)!;
    removeConflict.focus();
    fireEvent.click(removeConflict);

    await waitFor(() => expect(lastParams()?.get("crisisType")).toBe("natural hazard::flood"));
    const trigger = screen.getByRole("button", { name: "panel.crisisLayer.crisisTypeLabel" });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("disables the filter at Signals and says why", () => {
    renderSection({ layers: JSON.stringify([layer("signals")]), crisisType: "conflict::riots" });

    expect(screen.getByText("panel.crisisLayer.signalsNote")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "panel.crisisLayer.crisisTypeLabel" })).toBeDisabled();
  });

  it("keeps focus on the filter after a pick", async () => {
    renderSection({ layers: JSON.stringify([layer("events")]) });
    const trigger = screen.getByRole("button", { name: "panel.crisisLayer.allCrisisTypes" });

    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("option", { name: "Conflict" }));

    const filter = () => screen.getByRole("button", { name: "panel.crisisLayer.crisisTypeLabel" });
    await waitFor(() => expect(filter()).toHaveFocus());
  });

  it("clears a filter from the keyboard and keeps focus on the filter", async () => {
    renderSection({ layers: JSON.stringify([layer("events")]), crisisType: "conflict::riots", severity: "all" });
    const clear = screen.getByRole("button", { name: "panel.crisisLayer.removeFilter" });

    clear.focus();
    expect(fireEvent.keyDown(clear, { key: "Enter", code: "Enter" })).toBe(true);
    fireEvent.click(clear);

    await waitFor(() => expect(screen.getByRole("button", { name: "panel.crisisLayer.allCrisisTypes" })).toHaveFocus());
  });

  it("collapses three pills into one that clears the whole filter", async () => {
    const { lastParams } = renderSection({
      layers: JSON.stringify([layer("events")]),
      crisisType: "conflict::riots,natural hazard::flood,famine::famine",
      severity: "all",
    });

    expect(screen.getByText("panel.crisisLayer.selectedCount")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "panel.crisisLayer.removeFilter" })).not.toBeInTheDocument();

    const clear = screen.getByRole("button", { name: "panel.crisisLayer.clearCrisisTypes" });
    clear.focus();
    fireEvent.click(clear);

    await waitFor(() => expect(lastParams()?.has("crisisType")).toBe(false));
    expect(screen.getByRole("button", { name: "panel.crisisLayer.allCrisisTypes" })).toHaveFocus();
  });

  it("narrows all severities to one level and goes back to all when it is unticked", async () => {
    const { lastParams } = renderSection({ layers: JSON.stringify([layer("alerts")]), severity: "all" });

    fireEvent.click(screen.getByRole("button", { name: "panel.crisisLayer.allSeverities" }));
    fireEvent.click(await screen.findByRole("option", { name: /common\.severities\.medium/ }));
    await waitFor(() => expect(lastParams()?.get("severity")).toBe("medium"));

    fireEvent.click(screen.getByRole("button", { name: /panel\.crisisLayer\.removeFilter/ }));
    await waitFor(() => expect(lastParams()?.get("severity")).toBe("all"));
  });

  it("announces the highlighted option on the trigger", async () => {
    renderSection({ layers: JSON.stringify([layer("events")]) });
    const trigger = screen.getByRole("button", { name: "panel.crisisLayer.allCrisisTypes" });

    fireEvent.click(trigger);
    await screen.findByRole("option", { name: "Conflict" });
    fireEvent.keyDown(trigger, { key: "ArrowDown", code: "ArrowDown" });

    const id = trigger.getAttribute("aria-activedescendant");
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)).toHaveAttribute("role", "option");
  });
});
