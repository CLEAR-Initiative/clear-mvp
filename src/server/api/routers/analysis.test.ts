import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Router tests for the unified analysis page. graphqlFetch is mocked; the
 * assertions cover the frame sent to clear-api (matched exactly server-side)
 * and how cited reports and events are hydrated into the source list.
 */

const graphqlFetch = vi.fn();
vi.mock("~/server/api/graphql", () => ({
  graphqlFetch: (...args: unknown[]) => graphqlFetch(...args),
  cookieHeaders: () => ({ Cookie: "better-auth.session_token=x" }),
}));

const { createCaller } = await import("~/server/api/root");
const { countryFrame, mapFigures, toAnalysisEvent } = await import("~/server/api/mappers/analysis");

function stubSession(role: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          session: { id: "s", userId: "u", expiresAt: "2099-01-01" },
          user: { id: "u", email: "a@b.c", role },
        }),
        { status: 200 },
      ),
    ),
  );
}

const auto = (id: string, locationIds: string[], extra: Record<string, unknown> = {}) => ({
  id,
  title: null,
  locationIds,
  eventTypes: [],
  needSectors: [],
  windowStart: "2026-07-01T00:00:00.000Z",
  cadence: "weekly",
  teamId: "t1",
  enabled: true,
  createdAt: "2026-09-28T00:00:00.000Z",
  ...extra,
});

const myTeams = { myTeams: [{ id: "t1" }] };

function caller() {
  return createCaller({ headers: new Headers({ cookie: "better-auth.session_token=x" }) });
}

const row = {
  id: "a1",
  locationIds: ["sdn"],
  eventTypes: [],
  needSectors: [],
  windowStart: "2026-01-01T00:00:00.000Z",
  windowEnd: "2026-12-31T23:59:59.000Z",
  generatedByModel: "claude-sonnet-4-6",
  generatedAt: "2026-09-29T06:12:00.000Z",
  schemaVersion: "v4",
  sourceReportIds: ["r1", "r2", "event:e1"],
  data: {
    ai_summary: { text: "Sudan summary.", source_report_ids: ["r1", "event:e1"] },
    sources: { reports: [{ report_id: "r1", report_title: "Listed report", source_url: "https://rw/1" }] },
    scenarios: { most_likely: "More fighting.", source_report_ids: ["event:e1"] },
  },
};

describe("analysis router", () => {
  beforeEach(() => {
    stubSession("viewer");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    graphqlFetch.mockReset();
  });

  it("builds the pipeline's calendar-year frame byte-for-byte", () => {
    expect(countryFrame("sdn", 2026)).toEqual({
      locationIds: ["sdn"],
      windowStart: "2026-01-01T00:00:00Z",
      windowEnd: "2026-12-31T23:59:59Z",
    });
  });

  it("reads the current year's country frame and hydrates cited reports and events", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query Analysis(")) return { analysis: row };
      if (query.includes("query ReportMeta")) {
        return {
          r0: { reportId: "r1", reportTitle: "Listed report", sourceUrl: "https://rw/1", publishedAt: null, source: { name: "OCHA" } },
          r1: { reportId: "r2", reportTitle: "Cited report", sourceUrl: "https://rw/2", publishedAt: "2026-09-01", source: { name: "WFP" } },
        };
      }
      if (query.includes("query CitedEvents")) {
        return { e0: { id: "e1", title: "Shelling in El Fasher", firstSignalCreatedAt: "2026-09-20T00:00:00Z" } };
      }
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });

    const result = await caller().analysis.current({ countryLocationId: "sdn", countryName: "Sudan" });

    const [, vars] = graphqlFetch.mock.calls[0]!;
    const year = new Date().getUTCFullYear();
    expect(vars).toEqual({ frame: countryFrame("sdn", year) });

    expect(result?.sources.map((s) => [s.id, s.title, s.url, s.publisher])).toEqual([
      ["r1", "Listed report", "https://rw/1", "OCHA"],
      ["r2", "Cited report", "https://rw/2", "WFP"],
      ["event:e1", "Shelling in El Fasher", "/event/e1", "CLEAR"],
    ]);
    expect(result?.eventSourceIds).toEqual(["event:e1"]);
    expect(result?.citedEvents.map((e) => [e.id, e.title])).toEqual([["e1", "Shelling in El Fasher"]]);
    expect(result?.summaryRefs).toEqual([1, 3]);
    expect(result?.scenarios?.mostLikely).toBe("More fighting.");
    expect(result?.scenarios?.refs).toEqual([3]);
    expect(result?.scope).toMatchObject({ name: "Sudan", locationIds: ["sdn"] });
  });

  it("uses the event title when a listed citation is the raw event id", async () => {
    graphqlFetch.mockImplementation(async (query: string, vars?: Record<string, string>) => {
      if (query.includes("query Analysis(")) {
        return {
          analysis: {
            ...row,
            sourceReportIds: ["r1", "event:e1", "event:e-missing"],
            data: {
              ai_summary: { text: "Sudan summary.", source_report_ids: ["event:e1", "event:e-missing"] },
              sources: {
                reports: [
                  { report_id: "r1", report_title: "Listed report", source_url: "https://rw/1" },
                  { report_id: "event:e1", report_title: "event:e1" },
                ],
              },
            },
          },
        };
      }
      if (query.includes("query ReportMeta")) {
        return {
          r0: { reportId: "r1", reportTitle: "Listed report", sourceUrl: "https://rw/1", publishedAt: null, source: { name: "OCHA" } },
        };
      }
      if (query.includes("query CitedEvents")) {
        const events: Record<string, unknown> = {};
        for (const [key, id] of Object.entries(vars ?? {})) {
          events[key] =
            id === "e1"
              ? { id: "e1", title: "Shelling in El Fasher", firstSignalCreatedAt: "2026-09-20T00:00:00Z" }
              : null;
        }
        return events;
      }
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });

    const result = await caller().analysis.current({ countryLocationId: "sdn", countryName: "Sudan" });

    expect(result?.sources.map((s) => [s.id, s.title])).toEqual([
      ["r1", "Listed report"],
      ["event:e1", "Shelling in El Fasher"],
      ["event:e-missing", ""],
    ]);
  });

  it("falls back to last year's frame, then to null", async () => {
    graphqlFetch.mockResolvedValue({ analysis: null });
    const result = await caller().analysis.current({ countryLocationId: "sdn", countryName: "Sudan" });
    expect(result).toBeNull();
    const year = new Date().getUTCFullYear();
    expect(graphqlFetch.mock.calls.map(([, v]) => (v as { frame: { windowStart: string } }).frame.windowStart)).toEqual([
      `${year}-01-01T00:00:00Z`,
      `${year - 1}-01-01T00:00:00Z`,
    ]);
  });

  it("pages the scope's events newest first and slims them for the map", async () => {
    graphqlFetch.mockResolvedValueOnce({
      eventsPage: {
        totalCount: 250,
        items: [
          {
            id: "e1",
            title: "Clashes",
            types: ["conflict"],
            severity: 4,
            firstSignalCreatedAt: "2026-09-20T00:00:00Z",
            lastSignalCreatedAt: "2026-09-21T00:00:00Z",
            casualties: null,
            populationDisplaced: "1200",
            representativePoint: { id: "p", name: "Town", level: 4, geometry: { type: "Point", coordinates: [25.3, 13.6] } },
            generalLocation: {
              id: "d",
              name: "El Fasher",
              level: 2,
              ancestors: [
                { id: "sdn", name: "Sudan", level: 0 },
                { id: "nd", name: "North Darfur", level: 1 },
              ],
            },
          },
        ],
      },
    });

    const result = await caller().analysis.events({ locationIds: ["sdn"], from: "2026-01-01T00:00:00.000Z" });

    expect(graphqlFetch.mock.calls[0]![1]).toEqual({
      input: { locationId: "sdn", from: "2026-01-01T00:00:00.000Z", orderBy: "CREATED_DESC", limit: 100 },
    });
    expect(result.totalCount).toBe(250);
    expect(result.items[0]).toMatchObject({
      id: "e1",
      point: [25.3, 13.6],
      populationDisplaced: 1200,
      locationName: "El Fasher",
      admin1: { id: "nd", name: "North Darfur" },
    });
  });

  it("uses cited events when the scope query is empty, and keeps the scope total otherwise", async () => {
    const cited = {
      id: "k1",
      title: "Clash in Kassala",
      types: ["conflict"],
      severity: 3,
      firstSignalCreatedAt: "2026-09-02T00:00:00Z",
      lastSignalCreatedAt: "2026-09-02T00:00:00Z",
      casualties: null,
      populationDisplaced: null,
      representativePoint: { id: "p", name: "Kassala", level: 2, geometry: { type: "Point", coordinates: [36.4, 15.4] } },
      generalLocation: { id: "ks", name: "Kassala", level: 1 },
    };
    graphqlFetch.mockResolvedValueOnce({ eventsPage: { totalCount: 0, items: [] } }).mockResolvedValueOnce({ e0: cited });

    const empty = await caller().analysis.events({
      locationIds: ["kassala"],
      from: "2026-07-01T00:00:00.000Z",
      citedIds: ["event:k1"],
    });

    expect(empty.totalCount).toBe(1);
    expect(empty.items.map((e) => e.id)).toEqual(["k1"]);
    expect(graphqlFetch).toHaveBeenCalledTimes(2);

    graphqlFetch.mockReset();
    graphqlFetch.mockResolvedValueOnce({
      eventsPage: { totalCount: 4495, items: [{ ...cited, id: "e1" }] },
    });
    const full = await caller().analysis.events({
      locationIds: ["sdn"],
      from: "2026-01-01T00:00:00.000Z",
      citedIds: ["event:k1"],
    });
    expect(full.totalCount).toBe(4495);
    expect(graphqlFetch).toHaveBeenCalledTimes(1);
  });

  it("still returns scope events when the citation list is longer than the recovery lookup", async () => {
    graphqlFetch.mockResolvedValueOnce({
      eventsPage: {
        totalCount: 3,
        items: [
          {
            id: "e1",
            title: "Shelling",
            types: [],
            severity: null,
            firstSignalCreatedAt: "2026-09-01T00:00:00Z",
            lastSignalCreatedAt: "2026-09-01T00:00:00Z",
            casualties: null,
            populationDisplaced: null,
            representativePoint: null,
            generalLocation: null,
          },
        ],
      },
    });

    const result = await caller().analysis.events({
      locationIds: ["sdn"],
      from: "2026-01-01T00:00:00.000Z",
      citedIds: Array.from({ length: 101 }, (_, i) => `event:c${i}`),
    });

    expect(result.totalCount).toBe(3);
    expect(graphqlFetch).toHaveBeenCalledTimes(1);
  });

  it("leaves a geometry-less event off the map rather than guessing", () => {
    const e = toAnalysisEvent({
      id: "e2",
      title: null,
      types: [],
      severity: null,
      firstSignalCreatedAt: "2026-09-01T00:00:00Z",
      lastSignalCreatedAt: "2026-09-01T00:00:00Z",
      casualties: null,
      populationDisplaced: null,
      representativePoint: null,
      generalLocation: { id: "nd", name: "North Darfur", level: 1 },
    });
    expect(e.point).toBeNull();
    expect(e.admin1).toEqual({ id: "nd", name: "North Darfur" });
  });

  it("reads the all-time tier for stock figures and ranks sectors by people in need", async () => {
    graphqlFetch.mockResolvedValueOnce({
      aggregatedDatapoint: {
        data: {
          idp_stock: { value: 8583274, value_low: 8583274, value_high: 8685273, newest_report_at: "2026-08-31" },
          refugees: { value: 2821106 },
          overall_pin: { value: 33699770, value_low: 19000000, value_high: 33699770 },
          pin_health: { value: 20270955 },
          pin_wash: { value: 25512902 },
          pin_wash_male: { value: 1 },
          returnee_stock: null,
          funding_received_usd: { value: 1 },
          funding_required_usd: { value: 2 },
        },
      },
    });
    const result = await caller().analysis.figures({ locationId: "sdn" });
    const [query, vars] = graphqlFetch.mock.calls[0]!;
    expect(query).toContain('windowKind: "all"');
    expect(vars).toMatchObject({ locationId: "sdn", windowStart: "1970-01-01T00:00:00Z" });
    expect(result.idpStock).toEqual({ value: 8583274, low: 8583274, high: 8685273, newestAt: "2026-08-31" });
    expect(result.refugees?.value).toBe(2821106);
    expect(result.returneeStock).toBeNull();
    expect(result.overallPin).toMatchObject({ low: 19000000, high: 33699770 });
    expect(result.pinBySector.map((r) => r.sector)).toEqual(["wash", "health"]);
    expect(result.fundingReceived).toBeNull();
    expect(result.fundingRequired).toBeNull();
  });

  it("loads needs from the scope's districts and does not expand a district scope", async () => {
    graphqlFetch.mockResolvedValueOnce({
      l0: {
        id: "sheikan",
        level: 2,
        population: "100000",
        ancestorIds: ["sdn"],
        metadata: [{ type: "msna_severity_082025", data: { sectors: { WASH: { label: "Severe", score: 50 } } } }],
        ancestors: [],
      },
      l1: {
        id: "umrawaba",
        level: 2,
        population: "50000",
        ancestorIds: ["sdn"],
        metadata: [{ type: "msna_severity_082025", data: { sectors: { WASH: { label: "Catastrophic", score: 80 } } } }],
        ancestors: [],
      },
    });
    const result = await caller().analysis.needs({ locationIds: ["sheikan", "umrawaba"] });
    expect(graphqlFetch).toHaveBeenCalledTimes(1);
    expect(graphqlFetch.mock.calls[0]?.[0]).toContain("query ScopeNeedsLocations");
    const wash = result.sectors.find((sector) => sector.key === "wash");
    expect(wash).toMatchObject({ saf: "Catastrophic", pin: 90_000 });
    expect(result.sectors.find((sector) => sector.key === "health")?.pin).toBeNull();
  });

  it("expands a country scope to admin-2 districts in one `within` query, with metadata", async () => {
    graphqlFetch.mockImplementation(async (query: string, vars?: Record<string, unknown>) => {
      if (query.includes("NeedsDistricts")) {
        // clear-api's admin2Needs scopes level-2 by `within` and returns each
        // district's trimmed metadata in one query — the mock honours `within`
        // so the test asserts server-side scoping, not a client-side filter.
        const within = (vars?.within as string[] | undefined) ?? [];
        const all = [
          {
            id: "sheikan",
            population: "10000",
            ancestorIds: ["sdn", "nk"],
            metadata: [{ type: "msna_severity_082025", data: { sectors: { Health: { label: "Extreme", score: 70 } } } }],
          },
          { id: "kabul", population: "10000", ancestorIds: ["afg"], metadata: [] },
        ];
        return { admin2Needs: all.filter((loc) => loc.ancestorIds.some((a) => within.includes(a))) };
      }
      if (vars?.l0 === "sdn") {
        return { l0: { id: "sdn", level: 0, population: null, ancestorIds: [], metadata: [], ancestors: [] } };
      }
      return {};
    });
    const result = await caller().analysis.needs({ locationIds: ["sdn"] });
    const districtCalls = graphqlFetch.mock.calls.filter(([query]) => (query as string).includes("NeedsDistricts"));
    // one list query for the districts — no per-district location(id) fan-out.
    expect(districtCalls).toHaveLength(1);
    expect(districtCalls[0]?.[1]).toEqual({ within: ["sdn"] });
    // kabul (Afghanistan) is excluded server-side; only Sudan's district contributes.
    expect(result.sectors.find((sector) => sector.key === "health")).toMatchObject({ saf: "Extreme", pin: 7_000 });
  });

  it("loads a large country's districts in a single query, not per-district calls", async () => {
    const districts = Array.from({ length: 200 }, (_, i) => ({
      id: `d${i}`,
      population: "1000",
      ancestorIds: ["sdn"],
      metadata: i === 0 ? [{ type: "msna_severity_082025", data: { sectors: { WASH: { label: "Severe", score: 40 } } } }] : [],
    }));
    graphqlFetch.mockImplementation(async (query: string, vars?: Record<string, unknown>) => {
      if (query.includes("NeedsDistricts")) return { admin2Needs: districts };
      if (vars?.l0 === "sdn") {
        return { l0: { id: "sdn", level: 0, population: null, ancestorIds: [], metadata: [], ancestors: [] } };
      }
      return {};
    });
    const result = await caller().analysis.needs({ locationIds: ["sdn"] });
    const districtCalls = graphqlFetch.mock.calls.filter(([query]) => (query as string).includes("NeedsDistricts"));
    // 200 districts fetched in ONE admin2Needs query — the old code fanned out to one location(id) per district.
    expect(districtCalls).toHaveLength(1);
    expect(result.sectors.find((sector) => sector.key === "wash")).toMatchObject({ saf: "Severe" });
  });

  it("reads funding from the analysis window and not from the all-time tier", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if ((query as string).includes("AnalysisWindowFunding")) {
        return {
          aggregatedDatapoint: {
            data: {
              funding_received_usd: { value: 1_200_000_000 },
              funding_required_usd: { value: 4_000_000_000 },
            },
          },
        };
      }
      return {
        aggregatedDatapoint: {
          data: { funding_received_usd: { value: 99 }, funding_required_usd: { value: 99 }, idp_stock: { value: 10 } },
        },
      };
    });
    const result = await caller().analysis.figures({
      locationId: "sdn",
      windowStart: "2026-01-01T00:00:00Z",
      windowEnd: "2026-12-31T23:59:59Z",
    });
    const fundingCall = graphqlFetch.mock.calls.find(([query]) => (query as string).includes("AnalysisWindowFunding"));
    expect(fundingCall?.[1]).toMatchObject({
      locationId: "sdn",
      windowStart: "2026-01-01T00:00:00Z",
      windowEnd: "2026-12-31T23:59:59Z",
      windowKind: "yearly",
    });
    expect(result.idpStock?.value).toBe(10);
    expect(result.fundingReceived?.value).toBe(1_200_000_000);
    expect(result.fundingRequired?.value).toBe(4_000_000_000);

    graphqlFetch.mockClear();
    await caller().analysis.figures({
      locationId: "gedaref",
      windowStart: "2026-07-01T00:00:00.000Z",
      windowEnd: null,
    });
    const rolling = graphqlFetch.mock.calls.find(([query]) => (query as string).includes("AnalysisWindowFunding"));
    expect(rolling?.[1]).toMatchObject({ windowKind: "window", windowStart: "2026-07-01T00:00:00.000Z" });
    expect((rolling?.[1] as { windowEnd: string }).windowEnd).not.toBe("1970-01-01T00:00:00Z");
  });

  it("maps a missing bucket to empty figures", () => {
    expect(mapFigures(null)).toEqual({ idpStock: null, refugees: null, returneeStock: null, overallPin: null, pinBySector: [] });
  });

  it("reads a food stock stored as pin_food", () => {
    const figures = mapFigures({ pin_food: { value: 8_600_000 } });
    expect(figures.pinBySector).toEqual([
      expect.objectContaining({ sector: "food_security", figure: expect.objectContaining({ value: 8_600_000 }) }),
    ]);
  });

  it("rejects unauthenticated callers", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("null", { status: 200 })));
    await expect(caller().analysis.current({ countryLocationId: "sdn", countryName: "Sudan" })).rejects.toThrow();
  });

  it("lists the country frame and the team's automations with names and generation stamps", async () => {
    graphqlFetch.mockImplementation(async (query: string, vars: Record<string, unknown>) => {
      if (query.includes("query AnalysisMyTeams")) return myTeams;
      if (query.includes("query TeamAnalysisAutomations")) {
        expect(vars).toEqual({ teamId: "t1" });
        return { analysisAutomations: [auto("auto-1", ["sheikan", "umrawaba"])] };
      }
      if (query.includes("query ScopeLocations")) {
        const chain = [
          { id: "sdn", name: "Sudan", level: 0 },
          { id: "nk", name: "North Kordofan", level: 1 },
        ];
        return {
          l0: { id: "sheikan", name: "Sheikan", level: 2, parent: { id: "nk", name: "North Kordofan" }, ancestors: chain },
          l1: { id: "umrawaba", name: "Um Rawaba", level: 2, parent: { id: "nk", name: "North Kordofan" }, ancestors: chain },
        };
      }
      if (query.includes("query AnalysisStamps")) {
        const year = new Date().getUTCFullYear();
        expect(vars.f0).toEqual(countryFrame("sdn", year));
        expect(vars.f1).toEqual(countryFrame("sdn", year - 1));
        expect(vars.f2).toEqual({
          locationIds: ["sheikan", "umrawaba"],
          eventTypes: [],
          needSectors: [],
          windowStart: "2026-07-01T00:00:00.000Z",
          windowEnd: null,
        });
        return { a0: null, a1: { id: "last-year", generatedAt: "2025-12-29T00:00:00Z" }, a2: null };
      }
      if (query.includes("query AnalysisHeadlines")) {
        // Only the frame that exists (last year's) has its payload read.
        expect(query).toContain("h0: analysis(frame: $f0) { data }");
        expect(query).not.toContain("h1");
        expect(vars).toEqual({ f0: countryFrame("sdn", new Date().getUTCFullYear() - 1) });
        return { h0: { data: { ai_summary: { text: "Fighting spread to Kordofan. Displacement rose." } } } };
      }
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });

    const result = await caller().analysis.scopes({ teamId: "t1", countries: [{ id: "sdn", name: "Sudan" }] });

    expect(result.countries).toEqual([
      {
        id: "sdn",
        name: "Sudan",
        analysisId: "last-year",
        generatedAt: "2025-12-29T00:00:00Z",
        headline: "Fighting spread to Kordofan.",
      },
    ]);
    expect(result.created[0]).toMatchObject({
      id: "auto-1",
      name: "Sheikan and Um Rawaba, North Kordofan, Sudan",
      countryId: "sdn",
      cadence: "weekly",
      analysisId: null,
      generatedAt: null,
    });
  });

  it("returns a null headline when the country analysis has no summary", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query AnalysisStamps")) return { a0: { id: "now", generatedAt: "2026-09-28T00:00:00Z" }, a1: null };
      if (query.includes("query AnalysisHeadlines")) return { h0: { data: {} } };
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    const result = await caller().analysis.scopes({ teamId: null, countries: [{ id: "sdn", name: "Sudan" }] });
    expect(result.countries[0]).toMatchObject({ analysisId: "now", headline: null });
  });

  it("never lists automations without a team", async () => {
    graphqlFetch.mockResolvedValue({ a0: null, a1: null });
    const result = await caller().analysis.scopes({ teamId: null, countries: [{ id: "sdn", name: "Sudan" }] });
    expect(result.created).toEqual([]);
    expect(graphqlFetch.mock.calls.some(([q]) => (q as string).includes("AnalysisAutomations"))).toBe(false);
  });

  it("reads a created analysis by its rolling frame", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query Analysis(")) return { analysis: { ...row, locationIds: ["sheikan"], windowEnd: null } };
      if (query.includes("query ReportMeta")) return {};
      if (query.includes("query CitedEvents")) return {};
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    const result = await caller().analysis.forFrame({
      locationIds: ["sheikan"],
      windowStart: "2026-07-01T00:00:00.000Z",
      name: "Sheikan, North Kordofan, Sudan",
    });
    expect(graphqlFetch.mock.calls[0]![1]).toEqual({
      frame: { locationIds: ["sheikan"], eventTypes: [], needSectors: [], windowStart: "2026-07-01T00:00:00.000Z", windowEnd: null },
    });
    expect(result?.scope).toMatchObject({ name: "Sheikan, North Kordofan, Sudan", windowEnd: null });
  });

  it("creates a rolling automation and requests its first version on the same frame", async () => {
    const automation = {
      id: "auto-9",
      locationIds: ["sheikan"],
      eventTypes: [],
      needSectors: [],
      windowStart: "2026-07-01T00:00:00.000Z",
    };
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [] })
      .mockResolvedValueOnce({ createAnalysisAutomation: automation })
      .mockResolvedValueOnce({ requestAnalysis: { id: "req-1", status: "PENDING" } });
    const result = await caller().analysis.create({ teamId: "t1", locationIds: ["sheikan"], cadence: "daily" });

    expect(graphqlFetch.mock.calls[0]![0]).toContain("query AnalysisMyTeams");
    expect(graphqlFetch.mock.calls[1]![0]).toContain("query TeamAnalysisAutomations");
    const [createQuery, createVars] = graphqlFetch.mock.calls[2]!;
    expect(createQuery).toContain("createAnalysisAutomation");
    const input = (createVars as { input: Record<string, unknown> }).input;
    expect(input).toMatchObject({ teamId: "t1", locationIds: ["sheikan"], cadence: "daily" });
    expect(input.windowStart).toMatch(/T00:00:00\.000Z$/);

    const [requestQuery, requestVars] = graphqlFetch.mock.calls[3]!;
    expect(requestQuery).toContain("requestAnalysis");
    expect(requestVars).toEqual({
      input: {
        teamId: "t1",
        locationIds: ["sheikan"],
        eventTypes: [],
        needSectors: [],
        windowStart: "2026-07-01T00:00:00.000Z",
        windowEnd: null,
      },
    });
    expect(result).toEqual({ id: "auto-9", firstVersionRequested: true, existing: false, cadence: "daily" });
  });

  it("still creates the analysis when the first-version request fails", async () => {
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [] })
      .mockResolvedValueOnce({
        createAnalysisAutomation: { id: "auto-9", locationIds: ["x"], eventTypes: [], needSectors: [], windowStart: "2026-07-01T00:00:00.000Z" },
      })
      .mockRejectedValueOnce(new Error("boom"));
    const result = await caller().analysis.create({ teamId: "t1", locationIds: ["x"], cadence: "weekly" });
    expect(result).toEqual({ id: "auto-9", firstVersionRequested: false, existing: false, cadence: "weekly" });
  });

  it("rejects unknown cadences and empty scopes before calling clear-api", async () => {
    await expect(caller().analysis.create({ teamId: "t1", locationIds: ["x"], cadence: "hourly" as "daily" })).rejects.toThrow();
    await expect(caller().analysis.create({ teamId: "t1", locationIds: [], cadence: "weekly" })).rejects.toThrow();
    expect(graphqlFetch).not.toHaveBeenCalled();
  });

  it("creates an on-request analysis weekly, requests its first version, then disables it", async () => {
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [] })
      .mockResolvedValueOnce({
        createAnalysisAutomation: { id: "auto-9", locationIds: ["x"], eventTypes: [], needSectors: [], windowStart: "2026-07-01T00:00:00.000Z" },
      })
      .mockResolvedValueOnce({ requestAnalysis: { id: "req-1", status: "PENDING" } })
      .mockResolvedValueOnce({ updateAnalysisAutomation: { id: "auto-9", cadence: "weekly", enabled: false } });
    const result = await caller().analysis.create({ teamId: "t1", locationIds: ["x"], cadence: "manual" });

    const calls = graphqlFetch.mock.calls;
    expect(calls[2]![0]).toContain("createAnalysisAutomation");
    expect((calls[2]![1] as { input: { cadence: string } }).input.cadence).toBe("weekly");
    expect(calls[3]![0]).toContain("requestAnalysis");
    expect(calls[4]![0]).toContain("updateAnalysisAutomation");
    expect(calls[4]![1]).toEqual({ id: "auto-9", input: { enabled: false } });
    expect(result).toEqual({ id: "auto-9", firstVersionRequested: true, existing: false, cadence: "manual" });
  });

  it("keeps an on-request analysis weekly and enabled when its first-version request fails", async () => {
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [] })
      .mockResolvedValueOnce({
        createAnalysisAutomation: { id: "auto-9", locationIds: ["x"], eventTypes: [], needSectors: [], windowStart: "2026-07-01T00:00:00.000Z" },
      })
      .mockRejectedValueOnce(new Error("queue down"));
    const result = await caller().analysis.create({ teamId: "t1", locationIds: ["x"], cadence: "manual" });

    expect(graphqlFetch).toHaveBeenCalledTimes(4);
    expect(graphqlFetch.mock.calls.some(([q]) => (q as string).includes("updateAnalysisAutomation"))).toBe(false);
    expect(result).toEqual({ id: "auto-9", firstVersionRequested: false, existing: false, cadence: "weekly" });
  });

  it("returns the team's analysis over the same areas instead of creating a second one", async () => {
    graphqlFetch.mockResolvedValueOnce(myTeams).mockResolvedValueOnce({
      analysisAutomations: [auto("auto-1", ["umrawaba", "sheikan"], { enabled: false })],
    });
    const result = await caller().analysis.create({ teamId: "t1", locationIds: ["sheikan", "umrawaba"], cadence: "daily" });
    expect(graphqlFetch).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ id: "auto-1", firstVersionRequested: false, existing: true, cadence: "manual" });
  });

  it("passes chosen event types, need sectors and title to clear-api", async () => {
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [] })
      .mockResolvedValueOnce({
        createAnalysisAutomation: {
          id: "auto-9",
          locationIds: ["sheikan"],
          eventTypes: ["fl", "dr"],
          needSectors: ["health"],
          windowStart: "2026-07-01T00:00:00.000Z",
        },
      })
      .mockResolvedValueOnce({ requestAnalysis: { id: "req-1", status: "PENDING" } });
    await caller().analysis.create({
      teamId: "t1",
      locationIds: ["sheikan"],
      cadence: "weekly",
      eventTypes: ["fl", "dr"],
      needSectors: ["health"],
      title: "Kordofan floods",
    });
    const createInput = (graphqlFetch.mock.calls[2]![1] as { input: Record<string, unknown> }).input;
    expect(createInput).toMatchObject({
      eventTypes: ["fl", "dr"],
      needSectors: ["health"],
      title: "Kordofan floods",
    });
  });

  it("treats the same areas with different event types as a new analysis", async () => {
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [auto("auto-1", ["sheikan"], { eventTypes: ["fl"] })] })
      .mockResolvedValueOnce({
        createAnalysisAutomation: { id: "auto-9", locationIds: ["sheikan"], eventTypes: ["dr"], needSectors: [], windowStart: "2026-07-01T00:00:00.000Z" },
      })
      .mockResolvedValueOnce({ requestAnalysis: { id: "req-1", status: "PENDING" } });
    const result = await caller().analysis.create({
      teamId: "t1",
      locationIds: ["sheikan"],
      cadence: "weekly",
      eventTypes: ["dr"],
    });
    expect(result).toMatchObject({ id: "auto-9", existing: false });
    expect(graphqlFetch.mock.calls[2]![0]).toContain("createAnalysisAutomation");
  });

  it("rejects creating an analysis for a team the caller is not in", async () => {
    graphqlFetch.mockResolvedValueOnce({ myTeams: [{ id: "other" }] });
    await expect(
      caller().analysis.create({ teamId: "t1", locationIds: ["x"], cadence: "weekly" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(graphqlFetch).toHaveBeenCalledTimes(1);
    expect(graphqlFetch.mock.calls[0]![0]).not.toContain("analysisAutomations(");
  });

  it("lets a platform admin create for a team they are not in", async () => {
    stubSession("admin");
    graphqlFetch
      .mockResolvedValueOnce({ analysisAutomations: [] })
      .mockResolvedValueOnce({
        createAnalysisAutomation: { id: "auto-9", locationIds: ["x"], eventTypes: [], needSectors: [], windowStart: "2026-07-01T00:00:00.000Z" },
      })
      .mockResolvedValueOnce({ requestAnalysis: { id: "req-1", status: "PENDING" } });
    const result = await caller().analysis.create({ teamId: "t1", locationIds: ["x"], cadence: "weekly" });
    expect(result).toMatchObject({ id: "auto-9", existing: false });
  });

  it("refreshes by requesting exactly the given frame", async () => {
    graphqlFetch.mockResolvedValueOnce({ requestAnalysis: { id: "req-2", status: "PENDING" } });
    const year = new Date().getUTCFullYear();
    const frame = countryFrame("sdn", year);
    const result = await caller().analysis.refresh({
      locationIds: frame.locationIds,
      windowStart: frame.windowStart,
      windowEnd: frame.windowEnd,
      teamId: null,
    });
    const [query, vars] = graphqlFetch.mock.calls[0]!;
    expect(query).toContain("requestAnalysis");
    expect(vars).toEqual({ input: { ...frame, eventTypes: [], needSectors: [], teamId: null } });
    expect(result).toEqual({ requested: true });
  });

  it("rejects a team refresh from outside the team", async () => {
    graphqlFetch.mockResolvedValueOnce({ myTeams: [{ id: "other" }] });
    await expect(
      caller().analysis.refresh({ locationIds: ["x"], windowStart: "2026-07-01T00:00:00.000Z", windowEnd: null, teamId: "t1" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(graphqlFetch).toHaveBeenCalledTimes(1);
  });

  it("propagates a failed refresh", async () => {
    graphqlFetch.mockResolvedValueOnce({ myTeams: [{ id: "t1" }] }).mockRejectedValueOnce(new Error("Forbidden"));
    await expect(
      caller().analysis.refresh({
        locationIds: ["x"],
        windowStart: "2026-07-01T00:00:00.000Z",
        windowEnd: null,
        teamId: "t1",
      }),
    ).rejects.toThrow();
  });

  it("pauses an analysis for manual updates and re-enables it on a cadence", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query AnalysisMyTeams")) return myTeams;
      if (query.includes("query TeamAnalysisAutomations")) return { analysisAutomations: [auto("auto-1", ["x"])] };
      return { updateAnalysisAutomation: { id: "auto-1" } };
    });
    await caller().analysis.setCadence({ id: "auto-1", cadence: "manual", teamId: "t1" });
    await caller().analysis.setCadence({ id: "auto-1", cadence: "weekly", teamId: "t1" });
    const updates = graphqlFetch.mock.calls.filter(([q]) => (q as string).includes("updateAnalysisAutomation"));
    expect(updates.map(([, v]) => v)).toEqual([
      { id: "auto-1", input: { enabled: false } },
      { id: "auto-1", input: { cadence: "weekly", enabled: true } },
    ]);
  });

  it("removes an automation of the caller's team", async () => {
    graphqlFetch
      .mockResolvedValueOnce(myTeams)
      .mockResolvedValueOnce({ analysisAutomations: [auto("auto-1", ["x"])] })
      .mockResolvedValueOnce({ deleteAnalysisAutomation: true });
    await caller().analysis.remove({ id: "auto-1", teamId: "t1" });
    expect(graphqlFetch.mock.calls[2]![0]).toContain("deleteAnalysisAutomation");
    expect(graphqlFetch.mock.calls[2]![1]).toEqual({ id: "auto-1" });
  });

  it("rejects remove and setCadence on a team the caller is not in", async () => {
    graphqlFetch.mockResolvedValue({ myTeams: [{ id: "other" }] });
    await expect(caller().analysis.remove({ id: "auto-1", teamId: "t1" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller().analysis.setCadence({ id: "auto-1", cadence: "daily", teamId: "t1" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(graphqlFetch.mock.calls.every(([q]) => (q as string).includes("query AnalysisMyTeams"))).toBe(true);
  });

  it("rejects remove and setCadence on an automation outside the given team", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query AnalysisMyTeams")) return myTeams;
      if (query.includes("query TeamAnalysisAutomations")) return { analysisAutomations: [auto("auto-1", ["x"])] };
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    await expect(caller().analysis.remove({ id: "auto-other", teamId: "t1" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      caller().analysis.setCadence({ id: "auto-other", cadence: "daily", teamId: "t1" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lets a platform admin remove and set cadence without the team checks", async () => {
    stubSession("admin");
    graphqlFetch.mockResolvedValue({ deleteAnalysisAutomation: true, updateAnalysisAutomation: { id: "auto-1" } });
    await caller().analysis.remove({ id: "auto-1", teamId: "t1" });
    await caller().analysis.setCadence({ id: "auto-1", cadence: "daily", teamId: "t1" });
    expect(graphqlFetch).toHaveBeenCalledTimes(2);
    expect(graphqlFetch.mock.calls[0]![0]).toContain("deleteAnalysisAutomation");
    expect(graphqlFetch.mock.calls[1]![0]).toContain("updateAnalysisAutomation");
  });

  it("lists no created analyses for a team the caller is not in", async () => {
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("analysisAutomations(")) throw new Error("Not a member of this team");
      if (query.includes("query AnalysisMyTeams")) return { myTeams: [{ id: "other" }] };
      if (query.includes("query AnalysisStamps")) return { a0: null, a1: null };
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    const result = await caller().analysis.scopes({ teamId: "t1", countries: [{ id: "sdn", name: "Sudan" }] });
    expect(result.created).toEqual([]);
    expect(result.countries).toMatchObject([{ id: "sdn", name: "Sudan" }]);
    expect(graphqlFetch.mock.calls.some(([q]) => (q as string).includes("analysisAutomations("))).toBe(false);
  });

  it("lists a team's created analyses for a platform admin outside that team", async () => {
    stubSession("admin");
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query AnalysisMyTeams")) return { myTeams: [] };
      if (query.includes("query TeamAnalysisAutomations")) return { analysisAutomations: [auto("auto-1", ["x"])] };
      if (query.includes("query ScopeLocations") || query.includes("query AnalysisStamps")) return {};
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    const result = await caller().analysis.scopes({ teamId: "t1", countries: [] });
    expect(result.created).toMatchObject([{ id: "auto-1" }]);
  });

  it("keeps created analyses with a null country when the location lookup fails twice", async () => {
    let lookups = 0;
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query AnalysisMyTeams")) return myTeams;
      if (query.includes("query TeamAnalysisAutomations")) return { analysisAutomations: [auto("auto-1", ["sheikan"])] };
      if (query.includes("query ScopeLocations")) {
        lookups += 1;
        throw new Error("timeout");
      }
      if (query.includes("query AnalysisStamps")) return { a0: null, a1: null, a2: null };
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    const result = await caller().analysis.scopes({ teamId: "t1", countries: [{ id: "sdn", name: "Sudan" }] });
    expect(lookups).toBe(2);
    expect(result.created).toHaveLength(1);
    expect(result.created[0]).toMatchObject({ id: "auto-1", name: "sheikan", countryId: null });
  });

  it("retries a failed location lookup once and uses the second answer", async () => {
    let lookups = 0;
    graphqlFetch.mockImplementation(async (query: string) => {
      if (query.includes("query AnalysisMyTeams")) return myTeams;
      if (query.includes("query TeamAnalysisAutomations")) return { analysisAutomations: [auto("auto-1", ["sheikan"])] };
      if (query.includes("query ScopeLocations")) {
        lookups += 1;
        if (lookups === 1) throw new Error("timeout");
        return {
          l0: { id: "sheikan", name: "Sheikan", level: 2, parent: null, ancestors: [{ id: "sdn", name: "Sudan", level: 0 }] },
        };
      }
      if (query.includes("query AnalysisStamps")) return { a0: null, a1: null, a2: null };
      throw new Error(`unexpected query ${query.slice(0, 40)}`);
    });
    const result = await caller().analysis.scopes({ teamId: "t1", countries: [{ id: "sdn", name: "Sudan" }] });
    expect(lookups).toBe(2);
    expect(result.created[0]).toMatchObject({ name: "Sheikan, Sudan", countryId: "sdn" });
  });

  it("merges a multi-district scope's events, newest first, without duplicates", async () => {
    const ev = (id: string, at: string) => ({
      id,
      title: id,
      types: [],
      severity: null,
      firstSignalCreatedAt: at,
      lastSignalCreatedAt: at,
      casualties: null,
      populationDisplaced: null,
      representativePoint: null,
      generalLocation: null,
    });
    graphqlFetch
      .mockResolvedValueOnce({ eventsPage: { totalCount: 2, items: [ev("a", "2026-09-10T00:00:00Z"), ev("shared", "2026-09-01T00:00:00Z")] } })
      .mockResolvedValueOnce({ eventsPage: { totalCount: 2, items: [ev("b", "2026-09-20T00:00:00Z"), ev("shared", "2026-09-01T00:00:00Z")] } });
    const result = await caller().analysis.events({ locationIds: ["d1", "d2"], from: "2026-07-01T00:00:00.000Z" });
    expect(graphqlFetch.mock.calls.map(([, v]) => (v as { input: { locationId: string } }).input.locationId)).toEqual(["d1", "d2"]);
    expect(result.items.map((e) => e.id)).toEqual(["b", "a", "shared"]);
    expect(result.totalCount).toBe(4);
  });
});
