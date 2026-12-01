import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";

/**
 * Crises are hidden behind the `crisis` flag while they are redesigned
 * (Ticket #1246). With the flag off, the bulk bar keeps Raise Alert and drops
 * Add to crisis and Create crisis.
 */

let crisisFlag = false;
vi.mock("~/components/feature-flags-provider", () => ({
  useFeatureEnabled: (key: string) => (key === "crisis" ? crisisFlag : true),
}));

vi.mock("~/trpc/react", () => ({
  api: {
    useUtils: () => ({}),
    auth: { me: { useQuery: () => ({ data: { user: { role: "admin", teamMemberships: [] } } }) } },
    crises: {
      listMenu: { useQuery: () => ({ data: [], isLoading: false }) },
      addEvent: { useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }) },
    },
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string) => `${ns}.${key}`,
}));

vi.mock("~/components/crisis/create-crisis-modal", () => ({
  CreateCrisisModal: () => <div data-testid="create-crisis-modal" />,
}));
vi.mock("./create-alert-modal", () => ({ CreateAlertModal: () => null }));

const { EventBulkBar } = await import("./event-bulk-bar");

function renderBar() {
  return render(
    <MantineProvider>
      <EventBulkBar selectedIds={["e1", "e2"]} suggestedTitle="Flood" defaultSeverity={3} onClear={() => {}} />
    </MantineProvider>,
  );
}

afterEach(() => {
  cleanup();
  crisisFlag = false;
});

describe("EventBulkBar", () => {
  it("offers only Raise Alert while the crisis flag is off", () => {
    renderBar();
    expect(screen.getByTestId("bulk-raise-alert")).toBeTruthy();
    expect(screen.queryByText("detection.bulk.addToCrisis")).toBeNull();
    expect(screen.queryByText("detection.bulk.createCrisis")).toBeNull();
    expect(screen.queryByTestId("create-crisis-modal")).toBeNull();
  });

  it("offers Add to crisis and Create crisis when the flag is on", () => {
    crisisFlag = true;
    renderBar();
    expect(screen.getByText("detection.bulk.addToCrisis")).toBeTruthy();
    expect(screen.getByText("detection.bulk.createCrisis")).toBeTruthy();
  });
});
