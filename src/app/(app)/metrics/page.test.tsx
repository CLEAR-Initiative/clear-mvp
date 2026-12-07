import { describe, expect, it, vi } from "vitest";

const { redirect } = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirect(url),
}));

import OldMetricsPage from "./page";

describe("Old Metrics route", () => {
  it("sends /metrics to /admin/metrics", async () => {
    await expect(OldMetricsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/admin/metrics");
  });

  it("keeps the query, which is the page's state", async () => {
    await expect(
      OldMetricsPage({ searchParams: Promise.resolve({ from: "2026-10-20", metric: "DETECTED_SAME_DAY" }) }),
    ).rejects.toThrow("REDIRECT:/admin/metrics?from=2026-10-20&metric=DETECTED_SAME_DAY");
  });
});
