import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import type { CycleUpdate } from "~/server/whats-new/cycle-updates";

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string) => `${ns ? `${ns}.` : ""}${key}`,
  useFormatter: () => ({
    dateTime: (d: Date) => d.toISOString().slice(0, 10),
    dateTimeRange: (a: Date, b: Date) => `${a.toISOString().slice(0, 10)} – ${b.toISOString().slice(0, 10)}`,
  }),
}));
const reportHandledError = vi.fn();
vi.mock("~/lib/report-handled-error", () => ({ reportHandledError: (...a: unknown[]) => reportHandledError(...a) }));

let query: { data?: CycleUpdate[]; isLoading: boolean; error: Error | null } = { isLoading: true, error: null };
vi.mock("~/trpc/react", () => ({
  api: { whatsNew: { list: { useQuery: () => query } } },
}));

const { default: WhatsNewPage } = await import("./page");

function renderPage() {
  return render(
    <MantineProvider>
      <WhatsNewPage />
    </MantineProvider>,
  );
}

const UPDATE: CycleUpdate = {
  id: "cu-17",
  title: "Cycle 17",
  startsOn: "2026-11-03",
  endsOn: "2026-11-14",
  intro: "Faster maps.",
  items: [
    { key: "a", title: "Location challenges", body: "Challenge a location.", href: "/detection", image: null },
    { key: "b", title: "Quicker map", body: null, href: null, image: null },
  ],
};

describe("What's new page", () => {
  it("lists each Cycle update with its dates, items and in-app links", () => {
    query = { data: [UPDATE], isLoading: false, error: null };
    renderPage();
    expect(screen.getByRole("heading", { name: "Cycle 17" })).toBeTruthy();
    expect(screen.getByText("2026-11-03 – 2026-11-14")).toBeTruthy();
    expect(screen.getByText("Location challenges")).toBeTruthy();
    const links = screen.getAllByRole("link", { name: "whatsNew.openInApp" });
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("/detection");
  });

  it("shows the empty state when nothing is published", () => {
    query = { data: [], isLoading: false, error: null };
    renderPage();
    expect(screen.getByText("whatsNew.empty")).toBeTruthy();
  });

  it("shows and reports a load error", () => {
    const error = new Error("Sanity query failed: 401");
    query = { data: undefined, isLoading: false, error };
    renderPage();
    expect(screen.getByText("whatsNew.error")).toBeTruthy();
    expect(reportHandledError).toHaveBeenCalledWith(error, { feature: "whats-new", stage: "list" });
  });
});
