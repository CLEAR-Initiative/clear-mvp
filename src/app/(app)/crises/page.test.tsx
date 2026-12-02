import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";

/**
 * The Crises list (Ticket #1810): every crisis, newest first, each linking to
 * its page, so a person finds a crisis again after creating it.
 */

const listResult: { data: unknown[] | undefined; isLoading: boolean; isError: boolean; isFetching: boolean } = {
  data: undefined,
  isLoading: false,
  isError: false,
  isFetching: false,
};
vi.mock("~/trpc/react", () => ({
  api: { crises: { list: { useQuery: () => listResult } } },
}));

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vars?: Record<string, unknown>) =>
    `${ns}.${key}${vars ? `:${JSON.stringify(vars)}` : ""}`,
  useFormatter: () => ({ dateTime: (d: Date) => d.toISOString().slice(0, 10) }),
}));

const { default: CrisesPage } = await import("./page");

function crisis(id: string, title: string | null, createdAt: string, events = 1) {
  return {
    id,
    title,
    createdAt,
    summary: null,
    severity: 4,
    generalLocation: null,
    needs: [],
    events: Array.from({ length: events }, (_, i) => ({ id: `${id}-e${i}`, types: [] })),
  };
}

function renderPage() {
  return render(
    <MantineProvider>
      <CrisesPage />
    </MantineProvider>,
  );
}

afterEach(() => {
  cleanup();
  listResult.data = undefined;
  listResult.isLoading = false;
  listResult.isError = false;
});

describe("CrisesPage", () => {
  it("lists crises newest first, each linking to its crisis page", () => {
    listResult.data = [
      crisis("old", "Drought in Sheikan", "2026-07-23T11:33:17Z"),
      crisis("new", "Explosions in Geisan", "2026-12-01T10:30:21Z", 2),
      crisis("mid", null, "2026-09-09T09:59:12Z"),
    ];
    renderPage();

    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/crisis/new?from=crises",
      "/crisis/mid?from=crises",
      "/crisis/old?from=crises",
    ]);
    expect(screen.getByText("Explosions in Geisan")).toBeTruthy();
    expect(screen.getByText("crises.untitled")).toBeTruthy();
    expect(screen.getByText('crises.created:{"date":"2026-12-01"}')).toBeTruthy();
    expect(screen.getByText('crises.eventCount:{"count":2}')).toBeTruthy();
  });

  it("says how to create one when there are none", () => {
    listResult.data = [];
    renderPage();
    expect(screen.getByText("crises.empty")).toBeTruthy();
  });

  it("says the list could not load", () => {
    listResult.isError = true;
    renderPage();
    expect(screen.getByText("crises.loadError")).toBeTruthy();
  });

  it("names the state of a crisis placed in a district", () => {
    listResult.data = [
      {
        ...crisis("d", "Shelling in Kadugli", "2026-11-30T08:00:00Z"),
        generalLocation: {
          id: "l3",
          name: "Kadugli",
          level: 3,
          ancestorIds: ["l0", "l1"],
          ancestors: [
            { id: "l0", name: "Sudan", level: 0 },
            { id: "l1", name: "South Kordofan", level: 1 },
          ],
        },
      },
    ];
    renderPage();
    expect(screen.getByText("South Kordofan")).toBeTruthy();
  });
});
