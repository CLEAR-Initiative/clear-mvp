import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { graphqlFetch, cookieHeaders } from "~/server/api/graphql";
import { fetchReportMeta, type ReportMeta } from "~/server/api/routers/situationAnalysis";
import {
  eventIdFromCitation,
  mapAnalysis,
  mapFigures,
  mapWindowFunding,
  countryFrame,
  toAnalysisEvent,
  toCreatedAnalysis,
  type Analysis,
  type AnalysisEvents,
  type AnalysisFigures,
  type AnalysisRow,
  type AnalysisScopes,
  type CountryAnalysisEntry,
  type GqlAnalysisEvent,
  type GqlAutomation,
  type GqlLabelLocation,
} from "~/server/api/mappers/analysis";
import { leadSentences } from "~/app/(app)/analysis/_components/situation/summary-citations";
import {
  ANALYSIS_CADENCES,
  MAX_CREATED_LOCATIONS,
  createdWindowStart,
  sameFrame,
  type AnalysisCadence,
} from "~/lib/analysis-view";
import { isPlatformAdmin } from "~/lib/roles";
import {
  aggregateScopeNeeds,
  districtsInScope,
  type AggregatedScopeNeeds,
  type RawNeedsLocation,
} from "~/lib/scope-needs";
import type { GqlUserComment } from "~/lib/types/graphql";

// Domain types live in the mapper; re-exported so existing imports keep compiling.
/**
 * Unified frame-scoped analysis (clear-api ADR-0007).
 *
 * The page reads what the pipeline has already generated; nothing is
 * generated on request. Events enter the analysis through the knowledgebase
 * incident tier (ADR-0006) and surface as `event:<id>` citations; the page's
 * map and timeline read the scope's events directly.
 */

const ANALYSIS_QUERY = `
  query Analysis($frame: AnalysisFrameInput!) {
    analysis(frame: $frame) {
      id
      locationIds
      eventTypes
      needSectors
      windowStart
      windowEnd
      data
      sourceReportIds
      generatedByModel
      generatedAt
      schemaVersion
    }
  }
`;

const EVENT_FIELDS = `
  id
  title
  types
  severity
  firstSignalCreatedAt
  lastSignalCreatedAt
  casualties
  populationDisplaced
  representativePoint { id name level geometry }
  generalLocation { id name level ancestors { id name level } }
`;

const EVENTS_PAGE_QUERY = `
  query AnalysisEvents($input: EventsPageInput) {
    eventsPage(input: $input) {
      totalCount
      items { ${EVENT_FIELDS} }
    }
  }
`;

const FIGURES_QUERY = `
  query AnalysisFigures($locationId: String, $windowStart: DateTime!, $windowEnd: DateTime!) {
    aggregatedDatapoint(
      locationId: $locationId
      windowStart: $windowStart
      windowEnd: $windowEnd
      windowKind: "all"
    ) {
      data
      newestSourceAt
    }
  }
`;

/** Funding for the analysis window. Yearly hits the country cache; anything else is computed for that window. */
const WINDOW_FUNDING_QUERY = `
  query AnalysisWindowFunding($locationId: String, $windowStart: DateTime!, $windowEnd: DateTime!, $windowKind: String!) {
    aggregatedDatapoint(
      locationId: $locationId
      windowStart: $windowStart
      windowEnd: $windowEnd
      windowKind: $windowKind
    ) {
      data
    }
  }
`;

/** A calendar-year start matches the stored yearly country bucket. */
function fundingWindowKind(windowStart: string): "yearly" | "window" {
  return /^\d{4}-01-01T00:00:00/.test(windowStart) ? "yearly" : "window";
}

/** clear-api clamps `eventsPage.limit` to 100. */
const EVENTS_LIMIT = 100;

/** Title/date for cited events, one aliased round trip. Best-effort. */
async function fetchEventMeta(
  ids: string[],
  headers: Record<string, string>,
): Promise<Map<string, GqlAnalysisEvent>> {
  const out = new Map<string, GqlAnalysisEvent>();
  if (ids.length === 0) return out;
  const fields = ids.map((_, i) => `e${i}: event(id: $e${i}) { ${EVENT_FIELDS} }`).join("\n");
  const params = ids.map((_, i) => `$e${i}: String!`).join(", ");
  const variables = Object.fromEntries(ids.map((id, i) => [`e${i}`, id]));
  try {
    const data = await graphqlFetch<Record<string, GqlAnalysisEvent | null>>(
      `query CitedEvents(${params}) {\n${fields}\n}`,
      variables,
      headers,
    );
    for (const ev of Object.values(data ?? {})) if (ev?.id) out.set(ev.id, ev);
  } catch {
    // Citations still number without titles.
  }
  return out;
}

const AUTOMATION_FIELDS = `
  id
  title
  locationIds
  eventTypes
  needSectors
  windowStart
  cadence
  teamId
  enabled
  createdAt
`;

/**
 * Keep this query separate from myTeams. If clear-api denies the automation
 * read, graphqlFetch rejects the whole response, including the membership list.
 */
const TEAM_AUTOMATIONS_QUERY = `
  query TeamAnalysisAutomations($teamId: String!) {
    analysisAutomations(teamId: $teamId) { ${AUTOMATION_FIELDS} }
  }
`;

const MY_TEAMS_QUERY = `
  query AnalysisMyTeams {
    myTeams { id }
  }
`;

const CREATE_AUTOMATION_MUTATION = `
  mutation CreateAnalysisAutomation($input: CreateAnalysisAutomationInput!) {
    createAnalysisAutomation(input: $input) { ${AUTOMATION_FIELDS} }
  }
`;

const REQUEST_ANALYSIS_MUTATION = `
  mutation RequestAnalysis($input: RequestAnalysisInput!) {
    requestAnalysis(input: $input) { id status }
  }
`;

const UPDATE_AUTOMATION_MUTATION = `
  mutation UpdateAnalysisAutomation($id: String!, $input: UpdateAnalysisAutomationInput!) {
    updateAnalysisAutomation(id: $id, input: $input) { id cadence enabled }
  }
`;

const DELETE_AUTOMATION_MUTATION = `
  mutation DeleteAnalysisAutomation($id: String!) {
    deleteAnalysisAutomation(id: $id)
  }
`;

const THREAD_QUERY = `
  query AnalysisThread($id: String!) {
    analysisAutomation(id: $id) {
      title
      comments {
        id
        comment
        createdAt
        isCommentReply
        repliedToCommentId
        user { id name image }
        tags { user { id name image } }
      }
      documents { id fileName reportId createdAt url }
    }
  }
`;

const RENAME_AUTOMATION_MUTATION = `
  mutation RenameAnalysis($id: String!, $input: UpdateAnalysisAutomationInput!) {
    updateAnalysisAutomation(id: $id, input: $input) { id }
  }
`;

const ADD_ANALYSIS_COMMENT = `
  mutation AddAnalysisComment($input: AddCommentInput!) {
    addComment(input: $input) { id comment createdAt }
  }
`;

interface AnalysisDocumentRow {
  id: string;
  fileName: string;
  reportId: string | null;
  createdAt: string;
  url: string | null;
}

type Caller = { user: { role: string } };

/** Platform admins can access any team. For other callers, myTeams must include the requested team. */
async function canAccessTeam(ctx: Caller, teamId: string, headers: Record<string, string>): Promise<boolean> {
  if (isPlatformAdmin(ctx.user.role)) return true;
  const data = await graphqlFetch<{ myTeams: { id: string }[] | null }>(MY_TEAMS_QUERY, {}, headers);
  return (data.myTeams ?? []).some((t) => t.id === teamId);
}

/** Call after checking that the caller belongs to the team or is a platform admin. */
async function fetchTeamAutomations(
  teamId: string,
  headers: Record<string, string>,
): Promise<GqlAutomation[]> {
  const data = await graphqlFetch<{ analysisAutomations: GqlAutomation[] | null }>(
    TEAM_AUTOMATIONS_QUERY,
    { teamId },
    headers,
  );
  return data.analysisAutomations ?? [];
}

/** The cadence a user picked for an automation: a disabled one updates only on request. */
function cadenceOf(a: GqlAutomation): AnalysisCadence {
  if (!a.enabled) return "manual";
  return (ANALYSIS_CADENCES as readonly string[]).includes(a.cadence) ? (a.cadence as AnalysisCadence) : "weekly";
}

function forbidden(): never {
  throw new TRPCError({ code: "FORBIDDEN", message: "You are not a member of this team" });
}

/** The team's automations; rejects a caller outside the team unless a platform admin. */
async function requireTeamAutomations(
  ctx: Caller,
  teamId: string,
  headers: Record<string, string>,
): Promise<GqlAutomation[]> {
  await requireTeamMember(ctx, teamId, headers);
  return fetchTeamAutomations(teamId, headers);
}

/**
 * An automation write: the caller must belong to `teamId` and the automation
 * to that team. Platform admins skip both checks and their GraphQL queries.
 */
async function requireTeamAutomation(
  ctx: Caller,
  teamId: string,
  id: string,
  headers: Record<string, string>,
): Promise<void> {
  if (isPlatformAdmin(ctx.user.role)) return;
  const automations = await requireTeamAutomations(ctx, teamId, headers);
  if (!automations.some((a) => a.id === id)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Analysis not found in this team" });
  }
}

/** A team-scoped request: the caller must belong to `teamId` unless a platform admin. */
async function requireTeamMember(ctx: Caller, teamId: string, headers: Record<string, string>): Promise<void> {
  if (!(await canAccessTeam(ctx, teamId, headers))) forbidden();
}

/**
 * Names and ancestor chains for scope labels, one aliased round trip, retried
 * once. Best-effort: an empty map leaves raw ids in the label and a null
 * country, which the UI lists everywhere rather than hiding.
 */
async function fetchLabelLocations(
  ids: string[],
  headers: Record<string, string>,
): Promise<Map<string, GqlLabelLocation>> {
  const out = new Map<string, GqlLabelLocation>();
  if (ids.length === 0) return out;
  const fields = ids
    .map((_, i) => `l${i}: location(id: $l${i}) { id name level parent { id name } ancestors { id name level } }`)
    .join("\n");
  const params = ids.map((_, i) => `$l${i}: String!`).join(", ");
  const variables = Object.fromEntries(ids.map((id, i) => [`l${i}`, id]));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const data = await graphqlFetch<Record<string, GqlLabelLocation | null>>(
        `query ScopeLocations(${params}) {\n${fields}\n}`,
        variables,
        headers,
      );
      for (const loc of Object.values(data ?? {})) if (loc?.id) out.set(loc.id, loc);
      return out;
    } catch {
      // Retry once, then fall back to raw ids in the label.
    }
  }
  return out;
}

const NEEDS_LOCATION_FIELDS = `
  id
  level
  population
  ancestorIds
  metadata { type data }
  ancestors { id level population metadata { type data } }
`;

/** Scope (input) locations, with their metadata and ancestors — a place finer
 * than a district reads its admin-2 ancestor (see `resolveDistrict`). Usually a
 * handful of ids, so a sequential batch loop is fine. */
async function fetchNeedsLocations(ids: string[], headers: Record<string, string>): Promise<RawNeedsLocation[]> {
  if (ids.length === 0) return [];
  const out: RawNeedsLocation[] = [];
  for (let offset = 0; offset < ids.length; offset += 30) {
    const slice = ids.slice(offset, offset + 30);
    const fields = slice.map((_, i) => `l${i}: location(id: $l${i}) { ${NEEDS_LOCATION_FIELDS} }`).join("\n");
    const params = slice.map((_, i) => `$l${i}: String!`).join(", ");
    const variables = Object.fromEntries(slice.map((id, i) => [`l${i}`, id]));
    const data = await graphqlFetch<Record<string, RawNeedsLocation | null>>(
      `query ScopeNeedsLocations(${params}) {\n${fields}\n}`,
      variables,
      headers,
    );
    for (let i = 0; i < slice.length; i++) {
      const loc = data?.[`l${i}`];
      if (loc?.id) out.push(loc);
    }
  }
  return out;
}

/** The scope's admin-2 districts with their Needs metadata, in ONE batched
 * clear-api query (`admin2Needs`). clear-api returns only the `ocha_3w` and
 * `msna_severity_082025` rows, with the large MSNA `raw` survey payload stripped
 * — the data the needs table never reads. This replaces a per-district fan-out
 * that transferred tens of MB and overran the request timeout. The districts are
 * level-2, so `resolveDistrict` reads each district's own metadata. */
async function fetchAdmin2Needs(
  parentIds: string[],
  headers: Record<string, string>,
): Promise<RawNeedsLocation[]> {
  if (parentIds.length === 0) return [];
  const data = await graphqlFetch<{ admin2Needs: Omit<RawNeedsLocation, "level">[] | null }>(
    `query NeedsDistricts($within: [String!]!) {
      admin2Needs(within: $within) { id population ancestorIds metadata { type data } }
    }`,
    { within: parentIds },
    headers,
  );
  return (data.admin2Needs ?? []).map((district) => ({ ...district, level: 2 }));
}

type FrameInput = {
  locationIds: string[];
  eventTypes?: string[];
  needSectors?: string[];
  windowStart: string;
  windowEnd: string | null;
};

/** Id and generation time of the current analysis per frame, in input order. */
async function fetchAnalysisStamps(
  frames: FrameInput[],
  headers: Record<string, string>,
): Promise<({ id: string; generatedAt: string } | null)[]> {
  if (frames.length === 0) return [];
  const fields = frames.map((_, i) => `a${i}: analysis(frame: $f${i}) { id generatedAt }`).join("\n");
  const params = frames.map((_, i) => `$f${i}: AnalysisFrameInput!`).join(", ");
  const variables = Object.fromEntries(frames.map((f, i) => [`f${i}`, f]));
  const data = await graphqlFetch<Record<string, { id: string; generatedAt: string } | null>>(
    `query AnalysisStamps(${params}) {\n${fields}\n}`,
    variables,
    headers,
  );
  return frames.map((_, i) => data?.[`a${i}`] ?? null);
}

/**
 * First summary sentence per frame, in input order. Reads `data` only for the
 * frames given (the ones known to exist). Best-effort: the list still renders
 * without headlines.
 */
async function fetchHeadlines(
  frames: FrameInput[],
  headers: Record<string, string>,
): Promise<(string | null)[]> {
  if (frames.length === 0) return [];
  const fields = frames.map((_, i) => `h${i}: analysis(frame: $f${i}) { data }`).join("\n");
  const params = frames.map((_, i) => `$f${i}: AnalysisFrameInput!`).join(", ");
  const variables = Object.fromEntries(frames.map((f, i) => [`f${i}`, f]));
  try {
    const data = await graphqlFetch<Record<string, { data: { ai_summary?: { text?: unknown } } | null } | null>>(
      `query AnalysisHeadlines(${params}) {\n${fields}\n}`,
      variables,
      headers,
    );
    return frames.map((_, i) => {
      const text = data?.[`h${i}`]?.data?.ai_summary?.text;
      if (typeof text !== "string" || !text.trim()) return null;
      return leadSentences(text, 1).lead || null;
    });
  } catch {
    return frames.map(() => null);
  }
}

/**
 * The pipeline lists only aggregation contributors in `sources.reports`; most
 * narrative citations (every event, many reports) are missing and would
 * render as bare numbers. Hydrate both kinds, then map.
 */
async function hydrateAnalysis(
  row: AnalysisRow,
  scopeName: string,
  headers: Record<string, string>,
): Promise<Analysis> {
  const listed = row.data?.sources?.reports ?? [];
  const listedIds = new Set(listed.map((r) => r.report_id).filter(Boolean));
  const missing = (row.sourceReportIds ?? []).filter((id) => id && !listedIds.has(id));
  const missingEvents = missing
    .map((id) => [id, eventIdFromCitation(id)] as const)
    .filter((p): p is readonly [string, string] => p[1] !== null);
  // A listed row can still carry the raw `event:` id as its title. Look those
  // up too, so a resolved event keeps its title instead of the citation id.
  const listedEvents = listed
    .map((r) => [r.report_id, r.report_id ? eventIdFromCitation(r.report_id) : null] as const)
    .filter((p): p is readonly [string, string] => p[1] !== null);
  const eventIds = [...new Set([...listedEvents, ...missingEvents].map(([, eventId]) => eventId))];
  const reportIds = [...listedIds, ...missing].filter(
    (id): id is string => !!id && eventIdFromCitation(id) === null,
  );

  const [reportMeta, eventMeta] = await Promise.all([
    fetchReportMeta(reportIds, headers),
    fetchEventMeta(eventIds, headers),
  ]);

  const withPublisher = listed.map((r) => {
    const eventId = r.report_id ? eventIdFromCitation(r.report_id) : null;
    if (eventId) {
      const ev = eventMeta.get(eventId);
      const resolvedTitle = ev?.title?.trim();
      if (ev && resolvedTitle) {
        return {
          ...r,
          report_title: resolvedTitle,
          source_url: r.source_url || `/event/${eventId}`,
          published_at: r.published_at ?? ev.firstSignalCreatedAt,
          publisher: "CLEAR",
        };
      }
      return r;
    }
    const name = r.report_id ? reportMeta.get(r.report_id)?.source?.name : undefined;
    return name ? { ...r, publisher: name } : r;
  });
  const hydratedReports = missing
    .map((id) => reportMeta.get(id))
    .filter((m): m is ReportMeta => !!m)
    .map((m) => ({
      report_id: m.reportId,
      report_title: m.reportTitle ?? undefined,
      source_url: m.sourceUrl ?? undefined,
      published_at: m.publishedAt ?? undefined,
      publisher: m.source?.name ?? undefined,
    }));
  const hydratedEvents = missingEvents
    .map(([citationId, eventId]) => {
      const ev = eventMeta.get(eventId);
      return ev
        ? {
            report_id: citationId,
            report_title: ev.title ?? undefined,
            source_url: `/event/${eventId}`,
            published_at: ev.firstSignalCreatedAt,
            publisher: "CLEAR",
          }
        : null;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  const analysis = mapAnalysis(
    {
      ...row,
      data: {
        ...row.data,
        sources: { reports: [...withPublisher, ...hydratedReports, ...hydratedEvents] },
      },
    },
    scopeName,
  );
  return { ...analysis, citedEvents: [...eventMeta.values()].map(toAnalysisEvent) };
}

export const RECORD_REPORT_EXPORTED_MUTATION = `
  mutation RecordReportExported($analysisId: String!) {
    recordReportExported(analysisId: $analysisId)
  }
`;

export const analysisRouter = createTRPCRouter({
  /**
   * Records `analysis.report_exported` in clear-api's activity log once a
   * report PDF is built. Best-effort: a failure only loses the log entry.
   */
  recordReportExported: protectedProcedure
    .input(z.object({ analysisId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const data = await graphqlFetch<{ recordReportExported: boolean }>(
          RECORD_REPORT_EXPORTED_MUTATION,
          { analysisId: input.analysisId },
          cookieHeaders(ctx),
        );
        return data.recordReportExported === true;
      } catch (err) {
        console.error("recordReportExported failed:", err);
        return false;
      }
    }),

  /**
   * The current analysis for a country (the country-default scope). Tries the
   * current year's frame, then last year's for the days after New Year before
   * the weekly run has written the new one.
   */
  current: protectedProcedure
    .input(z.object({ countryLocationId: z.string().min(1), countryName: z.string().min(1) }))
    .query(async ({ ctx, input }): Promise<Analysis | null> => {
      const headers = cookieHeaders(ctx);
      const year = new Date().getUTCFullYear();

      let row: AnalysisRow | null = null;
      for (const y of [year, year - 1]) {
        const res = await graphqlFetch<{ analysis: AnalysisRow | null }>(
          ANALYSIS_QUERY,
          { frame: countryFrame(input.countryLocationId, y) },
          headers,
        );
        row = res.analysis;
        if (row) break;
      }
      return row ? hydrateAnalysis(row, input.countryName, headers) : null;
    }),

  /**
   * A created analysis: the rolling frame an automation keeps current. Null
   * until the pipeline's first run for the frame has landed.
   */
  forFrame: protectedProcedure
    .input(
      z.object({
        locationIds: z.array(z.string().min(1)).min(1),
        eventTypes: z.array(z.string()).default([]),
        needSectors: z.array(z.string()).default([]),
        windowStart: z.string().datetime(),
        name: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }): Promise<Analysis | null> => {
      const headers = cookieHeaders(ctx);
      const { name, ...frame } = input;
      const res = await graphqlFetch<{ analysis: AnalysisRow | null }>(
        ANALYSIS_QUERY,
        { frame: { ...frame, windowEnd: null } },
        headers,
      );
      return res.analysis ? hydrateAnalysis(res.analysis, name, headers) : null;
    }),

  /**
   * Every analysis the team can open: one per country (the weekly country
   * frame) and the team's created ones, named from their locations. Only the
   * row id and timestamp are read here; the payload loads on selection.
   */
  scopes: protectedProcedure
    .input(
      z.object({
        teamId: z.string().nullable(),
        countries: z.array(z.object({ id: z.string().min(1), name: z.string().min(1) })),
      }),
    )
    .query(async ({ ctx, input }): Promise<AnalysisScopes> => {
      const headers = cookieHeaders(ctx);
      const year = new Date().getUTCFullYear();

      // Country analyses are available even when the caller can't read the team's automations.
      let automations: GqlAutomation[] = [];
      if (input.teamId && (await canAccessTeam(ctx, input.teamId, headers))) {
        automations = await fetchTeamAutomations(input.teamId, headers);
      }

      const locationIds = [...new Set(automations.flatMap((a) => a.locationIds))];
      const frames = [
        ...input.countries.flatMap((c) => [countryFrame(c.id, year), countryFrame(c.id, year - 1)]),
        ...automations.map((a) => ({
          locationIds: a.locationIds,
          eventTypes: a.eventTypes,
          needSectors: a.needSectors,
          windowStart: a.windowStart,
          windowEnd: null,
        })),
      ];
      const [locations, stamps] = await Promise.all([
        fetchLabelLocations(locationIds, headers),
        fetchAnalysisStamps(frames, headers),
      ]);

      // Headlines only for the country frame that exists (this year's, else last year's).
      const existing = input.countries
        .map((c, i) => {
          if (stamps[2 * i]) return { i, frame: countryFrame(c.id, year) };
          if (stamps[2 * i + 1]) return { i, frame: countryFrame(c.id, year - 1) };
          return null;
        })
        .filter((e): e is { i: number; frame: ReturnType<typeof countryFrame> } => e !== null);
      const headlines = await fetchHeadlines(
        existing.map((e) => e.frame),
        headers,
      );
      const headlineOf = new Map(existing.map((e, k) => [e.i, headlines[k] ?? null]));

      const countries = input.countries.map((c, i): CountryAnalysisEntry => {
        const stamp = stamps[2 * i] ?? stamps[2 * i + 1] ?? null;
        return {
          id: c.id,
          name: c.name,
          analysisId: stamp?.id ?? null,
          generatedAt: stamp?.generatedAt ?? null,
          headline: headlineOf.get(i) ?? null,
        };
      });
      const offset = input.countries.length * 2;
      const created = automations.map((a, i) => toCreatedAnalysis(a, locations, stamps[offset + i] ?? null));
      return { countries, created };
    }),

  /**
   * Create an analysis over one or more areas: a rolling automation keeps it
   * current, plus a one-off request for the same rolling frame so the first
   * version comes from the on-demand queue (polled every minute) instead of
   * waiting for the automation sensor's hourly poll. "manual" disables the
   * automation once that request is in, so it only updates on request; if
   * the request fails the automation stays on weekly so a first version still
   * comes. The team already covering the same areas gets that analysis back
   * instead of a second one. Team membership is checked here; the role
   * (admin / analyst) by clear-api.
   */
  create: protectedProcedure
    .input(
      z.object({
        teamId: z.string().min(1),
        locationIds: z.array(z.string().min(1)).min(1).max(MAX_CREATED_LOCATIONS),
        cadence: z.enum(ANALYSIS_CADENCES),
        eventTypes: z.array(z.string().min(1)).default([]),
        needSectors: z.array(z.string().min(1)).default([]),
        title: z.string().trim().max(120).optional(),
      }),
    )
    .mutation(
      async ({
        ctx,
        input,
      }): Promise<{ id: string; firstVersionRequested: boolean; existing: boolean; cadence: AnalysisCadence }> => {
        const headers = cookieHeaders(ctx);
        const automations = await requireTeamAutomations(ctx, input.teamId, headers);
        // Event types and need sectors are part of the frame's identity: the same
        // areas with different types or sectors is a different analysis.
        const same = automations.find((a) =>
          sameFrame(
            { locationIds: a.locationIds, eventTypes: a.eventTypes, needSectors: a.needSectors },
            { locationIds: input.locationIds, eventTypes: input.eventTypes, needSectors: input.needSectors },
          ),
        );
        if (same) {
          return { id: same.id, firstVersionRequested: false, existing: true, cadence: cadenceOf(same) };
        }

        const res = await graphqlFetch<{ createAnalysisAutomation: GqlAutomation }>(
          CREATE_AUTOMATION_MUTATION,
          {
            input: {
              teamId: input.teamId,
              locationIds: input.locationIds,
              eventTypes: input.eventTypes,
              needSectors: input.needSectors,
              ...(input.title ? { title: input.title } : {}),
              // clear-api has no "manual" cadence; the automation is disabled below.
              cadence: input.cadence === "manual" ? "weekly" : input.cadence,
              windowStart: createdWindowStart(),
            },
          },
          headers,
        );
        const automation = res.createAnalysisAutomation;

        // Best-effort: without it the automation still generates, just on its hourly poll.
        let firstVersionRequested = true;
        try {
          await graphqlFetch(
            REQUEST_ANALYSIS_MUTATION,
            {
              input: {
                teamId: input.teamId,
                locationIds: automation.locationIds,
                eventTypes: automation.eventTypes,
                needSectors: automation.needSectors,
                windowStart: automation.windowStart,
                windowEnd: null,
              },
            },
            headers,
          );
        } catch {
          firstVersionRequested = false;
        }

        let cadence: AnalysisCadence = input.cadence;
        if (input.cadence === "manual") {
          // Disabled before its first version, it would never generate: stay weekly.
          cadence = "weekly";
          if (firstVersionRequested) {
            try {
              await graphqlFetch(UPDATE_AUTOMATION_MUTATION, { id: automation.id, input: { enabled: false } }, headers);
              cadence = "manual";
            } catch {
              // Still weekly, which the user can change.
            }
          }
        }
        return { id: automation.id, firstVersionRequested, existing: false, cadence };
      },
    ),

  /**
   * Ask for a new version of a frame now. The pipeline drains the request
   * queue within about a minute and writes a new version of the same frame.
   * Admin / analyst, enforced by clear-api; errors propagate to the UI.
   */
  refresh: protectedProcedure
    .input(
      z.object({
        locationIds: z.array(z.string().min(1)).min(1).max(MAX_CREATED_LOCATIONS),
        eventTypes: z.array(z.string()).default([]),
        needSectors: z.array(z.string()).default([]),
        windowStart: z.string().datetime(),
        windowEnd: z.string().datetime().nullable(),
        teamId: z.string().nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const headers = cookieHeaders(ctx);
      if (input.teamId) await requireTeamMember(ctx, input.teamId, headers);
      await graphqlFetch(REQUEST_ANALYSIS_MUTATION, { input }, headers);
      return { requested: true as const };
    }),

  /**
   * Change how often a created analysis updates; "manual" pauses the
   * automation. The caller must belong to the team that owns it.
   */
  setCadence: protectedProcedure
    .input(z.object({ id: z.string().min(1), cadence: z.enum(ANALYSIS_CADENCES), teamId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const headers = cookieHeaders(ctx);
      await requireTeamAutomation(ctx, input.teamId, input.id, headers);
      await graphqlFetch(
        UPDATE_AUTOMATION_MUTATION,
        {
          id: input.id,
          input: input.cadence === "manual" ? { enabled: false } : { cadence: input.cadence, enabled: true },
        },
        headers,
      );
      return { id: input.id };
    }),

  /**
   * Stop and remove a created analysis. Its generated rows stay in history.
   * The caller must belong to the team that owns it.
   */
  remove: protectedProcedure
    .input(z.object({ id: z.string().min(1), teamId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const headers = cookieHeaders(ctx);
      await requireTeamAutomation(ctx, input.teamId, input.id, headers);
      await graphqlFetch<{ deleteAnalysisAutomation: boolean }>(DELETE_AUTOMATION_MUTATION, { id: input.id }, headers);
      return { id: input.id };
    }),

  /**
   * Title, discussion, and uploaded files for one analysis automation.
   * Empty when the automation is gone. The page keeps a local copy when this
   * call cannot be served yet.
   */
  thread: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const data = await graphqlFetch<{
        analysisAutomation: {
          title: string | null;
          comments: GqlUserComment[];
          documents: AnalysisDocumentRow[];
        } | null;
      }>(THREAD_QUERY, { id: input.id }, cookieHeaders(ctx));
      return (
        data.analysisAutomation ?? {
          title: null,
          comments: [] as GqlUserComment[],
          documents: [] as AnalysisDocumentRow[],
        }
      );
    }),

  /** Store the display name on the automation. Blank is rejected here. */
  rename: protectedProcedure
    .input(z.object({ id: z.string().min(1), teamId: z.string().min(1), title: z.string().trim().min(1).max(120) }))
    .mutation(async ({ ctx, input }) => {
      const headers = cookieHeaders(ctx);
      await requireTeamAutomation(ctx, input.teamId, input.id, headers);
      await graphqlFetch(RENAME_AUTOMATION_MUTATION, { id: input.id, input: { title: input.title } }, headers);
      return { id: input.id, title: input.title };
    }),

  /** Add a discussion comment on the automation. The thread is shared. */
  comment: protectedProcedure
    .input(z.object({ id: z.string().min(1), comment: z.string().trim().min(1).max(4000) }))
    .mutation(async ({ ctx, input }) => {
      const data = await graphqlFetch<{ addComment: { id: string; comment: string; createdAt: string } }>(
        ADD_ANALYSIS_COMMENT,
        { input: { analysisAutomationId: input.id, comment: input.comment } },
        cookieHeaders(ctx),
      );
      return data.addComment;
    }),

  /**
   * MSNA scores, district population and OCHA 3W for the scope's locations.
   * A country or state expands to its admin-2 districts. People in need are
   * summed and partners merged. Nothing is read from a crisis entity.
   */
  needs: protectedProcedure
    .input(z.object({ locationIds: z.array(z.string().min(1)).min(1).max(MAX_CREATED_LOCATIONS) }))
    .query(async ({ ctx, input }): Promise<AggregatedScopeNeeds> => {
      const headers = cookieHeaders(ctx);
      const scope = await fetchNeedsLocations(input.locationIds, headers);
      const parents = scope.filter((loc) => loc.level < 2).map((loc) => loc.id);
      let level2: RawNeedsLocation[] = [];
      if (parents.length > 0) {
        level2 = await fetchAdmin2Needs(parents, headers);
      }
      return aggregateScopeNeeds(districtsInScope(scope, level2));
    }),

  /**
   * Breakdown figures for the KPI cards (inside vs abroad, people in need by
   * sector) from the scope's all-time aggregation. Funding, when a window is
   * given, comes from that window's bucket — never the all-time tier, which
   * sums funding across years. Missing fields come back null.
   */
  figures: protectedProcedure
    .input(
      z.object({
        locationId: z.string().min(1),
        windowStart: z.string().min(1).optional(),
        windowEnd: z.string().min(1).nullable().optional(),
      }),
    )
    .query(async ({ ctx, input }): Promise<AnalysisFigures> => {
      const headers = cookieHeaders(ctx);
      const res = await graphqlFetch<{ aggregatedDatapoint: { data: Record<string, unknown> } | null }>(
        FIGURES_QUERY,
        {
          locationId: input.locationId,
          windowStart: "1970-01-01T00:00:00Z",
          windowEnd: new Date().toISOString(),
        },
        headers,
      );
      const stocks = mapFigures(res.aggregatedDatapoint?.data);
      if (!input.windowStart) return { ...stocks, fundingReceived: null, fundingRequired: null };
      const funding = await graphqlFetch<{ aggregatedDatapoint: { data: Record<string, unknown> } | null }>(
        WINDOW_FUNDING_QUERY,
        {
          locationId: input.locationId,
          windowStart: input.windowStart,
          windowEnd: input.windowEnd ?? new Date().toISOString(),
          windowKind: fundingWindowKind(input.windowStart),
        },
        headers,
      );
      return { ...stocks, ...mapWindowFunding(funding.aggregatedDatapoint?.data) };
    }),

  /**
   * Events in the scope since `from`, newest first, for the map and timeline.
   * clear-api filters to each location's whole admin subtree; a multi-district
   * scope is fetched per district and merged.
   */
  events: protectedProcedure
    .input(
      z.object({
        locationIds: z.array(z.string().min(1)).min(1).max(MAX_CREATED_LOCATIONS),
        from: z.string().datetime(),
        eventTypes: z.array(z.string()).optional(),
        /**
         * `event:<id>` citations from the analysis. Used only when the scope
         * query is empty. The lookup itself stays at EVENTS_LIMIT; a longer
         * list must not reject the whole events request.
         */
        citedIds: z.array(z.string()).max(2_000).optional(),
      }),
    )
    .query(async ({ ctx, input }): Promise<AnalysisEvents> => {
      const headers = cookieHeaders(ctx);
      const types = input.eventTypes?.filter(Boolean) ?? [];
      const pages = await Promise.all(
        input.locationIds.map((locationId) =>
          graphqlFetch<{ eventsPage: { totalCount: number; items: GqlAnalysisEvent[] } }>(
            EVENTS_PAGE_QUERY,
            {
              input: {
                locationId,
                from: input.from,
                orderBy: "CREATED_DESC",
                limit: EVENTS_LIMIT,
                ...(types.length > 0 ? { eventTypes: types } : {}),
              },
            },
            headers,
          ),
        ),
      );
      const seen = new Set<string>();
      const pageItems = pages
        .flatMap((p) => p.eventsPage.items)
        .filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
      const pageTotal = pages.reduce((n, p) => n + p.eventsPage.totalCount, 0);
      // A district query can miss events the write-up cited (location, window, or type).
      // An empty page then reads as "0 events" next to a header that names those citations.
      let recovered: GqlAnalysisEvent[] = [];
      if (pageTotal === 0) {
        const missing = [...new Set((input.citedIds ?? []).map(eventIdFromCitation).filter((id): id is string => !!id && !seen.has(id)))];
        if (missing.length > 0) {
          recovered = [...(await fetchEventMeta(missing.slice(0, EVENTS_LIMIT), headers)).values()];
        }
      }
      const items = [...pageItems, ...recovered]
        .map(toAnalysisEvent)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, EVENTS_LIMIT);
      return {
        totalCount: pageTotal > 0 ? pageTotal : items.length,
        items,
      };
    }),
});
