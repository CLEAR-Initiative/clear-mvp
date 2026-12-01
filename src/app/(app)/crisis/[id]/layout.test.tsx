import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Crises are hidden behind the `crisis` flag while they are redesigned
 * (Ticket #1246). With the flag off, /crisis/<id> is a 404, so an old link,
 * a map pin or an Agent answer cannot open a crisis.
 */

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "session=abc" }),
}));

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));

const readFeatureFlag = vi.fn<(key: string, headers: Record<string, string>) => Promise<boolean>>();
vi.mock("~/server/feature-flags", () => ({
  readFeatureFlag: (key: string, headers: Record<string, string>) => readFeatureFlag(key, headers),
}));

const { default: CrisisLayout } = await import("./layout");

afterEach(() => {
  notFound.mockClear();
  readFeatureFlag.mockReset();
});

describe("CrisisLayout", () => {
  it("is a 404 while the crisis flag is off", async () => {
    readFeatureFlag.mockResolvedValue(false);
    await expect(CrisisLayout({ children: <p>crisis</p> })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(readFeatureFlag).toHaveBeenCalledWith("crisis", { Cookie: "session=abc" });
  });

  it("renders the crisis page when the flag is on", async () => {
    readFeatureFlag.mockResolvedValue(true);
    const out = await CrisisLayout({ children: <p>crisis</p> });
    expect(notFound).not.toHaveBeenCalled();
    expect(React.isValidElement(out)).toBe(true);
  });
});
