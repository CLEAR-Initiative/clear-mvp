import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("~/components/disaster-type-picker", () => ({ DisasterTypePicker: () => null }));

const { DetectionFilterPopover } = await import("./detection-filter-popover");

const seen = vi.fn();

function Harness({ options, complete }: { options: string[]; complete: boolean }) {
  const [sources, setSources] = useState<Set<string> | null>(null);
  seen(sources && [...sources].sort());
  return (
    <MantineProvider>
      <DetectionFilterPopover
        severities={new Set(["critical", "high", "medium", "low"])}
        onSeveritiesChange={() => undefined}
        typeFilters={[]}
        onTypeFiltersChange={() => undefined}
        hierarchy={[]}
        sourceOptions={options}
        sourceOptionsComplete={complete}
        sources={sources}
        onSourcesChange={setSources}
      />
    </MantineProvider>
  );
}

async function openWith(options: string[], complete = false) {
  render(<Harness options={options} complete={complete} />);
  fireEvent.click(screen.getByRole("button", { name: "filters.filter" }));
  await screen.findByText(options[0]!);
}

const tap = (name: string) => fireEvent.click(screen.getByText(name));

afterEach(() => {
  cleanup();
  seen.mockClear();
});

describe("DetectionFilterPopover sources", () => {
  it("filters on the only listed Source when it is tapped", async () => {
    await openWith(["INSO"]);
    tap("INSO");
    expect(seen).toHaveBeenLastCalledWith(["INSO"]);
  });

  it("isolates the first Source tapped, then toggles, and clears when none is left", async () => {
    await openWith(["ACLED", "Dataminr", "INSO"]);
    tap("INSO");
    expect(seen).toHaveBeenLastCalledWith(["INSO"]);
    tap("ACLED");
    expect(seen).toHaveBeenLastCalledWith(["ACLED", "INSO"]);
    tap("INSO");
    expect(seen).toHaveBeenLastCalledWith(["ACLED"]);
    tap("ACLED");
    expect(seen).toHaveBeenLastCalledWith(null);
  });

  it("keeps the filter on when every listed Source is picked, unless the list is complete", async () => {
    await openWith(["ACLED", "INSO"]);
    tap("INSO");
    tap("ACLED");
    expect(seen).toHaveBeenLastCalledWith(["ACLED", "INSO"]);
    cleanup();

    await openWith(["ACLED", "INSO"], true);
    tap("INSO");
    tap("ACLED");
    expect(seen).toHaveBeenLastCalledWith(null);
  });
});
