import { describe, expect, it, vi } from "vitest";

const { redirect } = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirect(url),
}));

import InsightsPage from "./page";

describe("Old Insights route", () => {
  it("sends /insights to Analysis", async () => {
    await expect(InsightsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/analysis");
    expect(redirect).toHaveBeenCalledWith("/analysis");
  });

  it("keeps a country query and renames an insights id to analysis", async () => {
    await expect(
      InsightsPage({ searchParams: Promise.resolve({ country: "sdn", tab: "needs" }) }),
    ).rejects.toThrow("REDIRECT:/analysis?country=sdn&tab=needs");

    await expect(
      InsightsPage({ searchParams: Promise.resolve({ insights: "auto-1" }) }),
    ).rejects.toThrow("REDIRECT:/analysis?analysis=auto-1");

    await expect(
      InsightsPage({ searchParams: Promise.resolve({ automation: "auto-1" }) }),
    ).rejects.toThrow("REDIRECT:/analysis?analysis=auto-1");
  });

  it("lets an analysis id win over an older name for it", async () => {
    await expect(
      InsightsPage({ searchParams: Promise.resolve({ analysis: "auto-2", insights: "auto-1" }) }),
    ).rejects.toThrow("REDIRECT:/analysis?analysis=auto-2");
  });
});
