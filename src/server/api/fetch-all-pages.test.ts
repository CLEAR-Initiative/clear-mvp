import { describe, expect, it } from "vitest";
import { API_PAGE_MAX, fetchAllPages } from "./fetch-all-pages";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));

function cappedServer(all: { id: string }[], cap = 100) {
  let inFlight = 0;
  let maxInFlight = 0;
  const fetchPage = async (offset: number, limit: number) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 1));
    inFlight--;
    return { items: all.slice(offset, offset + Math.min(limit, cap)), totalCount: all.length };
  };
  return { fetchPage, maxInFlight: () => maxInFlight };
}

describe("fetchAllPages", () => {
  it("returns every row when the server caps pages at 100", async () => {
    const all = rows(250);
    const result = await fetchAllPages(cappedServer(all).fetchPage);
    expect(result.map((r) => r.id)).toEqual(all.map((r) => r.id));
  });

  it("returns every row when the server cap is below the requested limit", async () => {
    const all = rows(230);
    const result = await fetchAllPages(cappedServer(all, 50).fetchPage);
    expect(result.map((r) => r.id)).toEqual(all.map((r) => r.id));
  });

  it("drops a row that shifted onto two pages", async () => {
    const all = rows(150);
    const fetchPage = async (offset: number, limit: number) => ({
      items: offset === 0 ? all.slice(0, API_PAGE_MAX) : all.slice(offset - 1, offset - 1 + limit),
      totalCount: all.length,
    });
    const result = await fetchAllPages(fetchPage);
    expect(result.map((r) => r.id)).toEqual(all.map((r) => r.id));
  });

  it("starts no new requests after a page fails", async () => {
    const all = rows(2000);
    let calls = 0;
    const fetchPage = async (offset: number, limit: number) => {
      calls++;
      await new Promise((r) => setTimeout(r, 1));
      if (offset === API_PAGE_MAX) throw new Error("page failed");
      return { items: all.slice(offset, offset + limit), totalCount: all.length };
    };
    await expect(fetchAllPages(fetchPage)).rejects.toThrow("page failed");
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(7);
  });

  it("keeps at most 6 requests in flight", async () => {
    const server = cappedServer(rows(2000));
    const result = await fetchAllPages(server.fetchPage);
    expect(result).toHaveLength(2000);
    expect(server.maxInFlight()).toBe(6);
  });
});
