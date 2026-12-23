"use client";

import { useState, useMemo, useCallback, useEffect, useRef, Suspense } from "react";
import { flushSync } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Box, Tabs, Button, Group } from "@mantine/core";
import { DetectionTabContentSkeleton } from "~/components/ui/detection-page-skeleton";
import { useDisclosure, useMediaQuery } from "@mantine/hooks";
import { IconPlus } from "@tabler/icons-react";
import { api } from "~/trpc/react";
import { ALL_COUNTRIES } from "~/hooks/use-team-country";
import type { MapMarker } from "~/components/map/crisis-map";
import { resolveCountryConfig, staticCountryBounds } from "~/lib/constants/country-config";
import { isoForCountryName } from "~/lib/constants/countries";
import { scopeIsosMissingPaintableBoundaries } from "~/lib/geo/country-mask";
import { useLastFocusedCountry } from "~/hooks/use-last-focused-country";
import { browseMapCamera } from "~/lib/map/country-picker-camera";
import { markerMatchesLocationScope } from "~/lib/map/marker-location-match";
import { alertsToMarkers, eventsToMarkers, signalsToMarkers, type CrisisMarker } from "../map/_components/map-markers-data";
import { PageHeader, FilterBar, RegionPicker } from "~/components/ui";
import type { GqlEvent, GqlAlert, GqlSignal } from "~/lib/types/graphql";
import {
  writeDetectionNavContext,
  writeDetectionNavEventIds,
  writeDetectionNavSignalIds,
} from "~/lib/detection-nav-context";

import { LiveAlertsTab, type AlertSortOrder } from "./_components/live-alerts-tab";
import { HistoryTab } from "./_components/history-tab";
import { DetectionFilterPopover } from "./_components/detection-filter-popover";
import { EventsTab } from "./_components/events-tab";
import { SignalsTab, type SignalSortOrder } from "./_components/signals-tab";
import { CreateSignalModal } from "~/components/create-signal-modal";
import { useHistoryFeed } from "./_hooks/use-history-feed";
import { useDetectionFilters } from "./_hooks/use-detection-filters";
import { useDetectionUrlSync } from "./_hooks/use-detection-url-sync";
import { ALERT_ORDER_MAP, DETECTION_PAGE_SIZE, EVENT_ORDER_MAP, SIGNAL_ORDER_MAP, type EventFeedSort } from "./_lib/feed-order";
import { combineGeometries } from "~/lib/analysis-view";
import detectionTabsStyles from "./detection-tabs.module.css";
import { detectionFiltersForAgent, useAgentCurrentView } from "~/lib/agent-current-view";
import { MapFirstView } from "./_components/map-first/map-first-view";
import { DEFAULT_DATE } from "./_lib/detection-model";

const PAGE_SIZE = DETECTION_PAGE_SIZE;

/** Tab order drives the sliding indicator geometry: equal slots. */
const DETECTION_TABS = ["alerts", "events", "signals", "history"];
const CANONICAL_TABS = new Set(DETECTION_TABS);
/** Legacy `live` slug → `alerts` (matches the Alerts label). */
function normalizeDetectionTab(raw: string | null): string | null {
  if (!raw) return null;
  if (raw === "live") return "alerts";
  if (CANONICAL_TABS.has(raw)) return raw;
  return null;
}

const TAB_STORAGE_KEY = "detection-active-tab";
/** Gap after underline paints before skeleton - one frame, not a full CSS duration. */
const TAB_SKELETON_DELAY_MS = 0;

function DetectionPageContent() {
  const t = useTranslations("detection");
  const router = useRouter();
  const searchParams = useSearchParams();

  // URL/defaults only on first render - sessionStorage restore happens after mount
  // to avoid SSR/client hydration mismatch.
  const initialTab = (): string => {
    const fromUrl = normalizeDetectionTab(searchParams.get("tab"));
    if (fromUrl) return fromUrl;
    return "events";
  };
  // indicatorTab = orange underline + active bg (phase 1);
  // pendingTab = optimistic panel skeleton (phase 2);
  // activeTab = queries / real panel; URL rewrite is phase 3 (when ready).
  const [activeTab, setActiveTab] = useState<string | null>(initialTab);
  const [indicatorTab, setIndicatorTab] = useState<string | null>(initialTab);
  const [pendingTab, setPendingTab] = useState<string | null>(null);
  const tabTransitionStartedAt = useRef(0);
  const tabHandoffTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabSkeletonTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRouteTab = useRef<string | null>(null);
  /** Fresh each render - true when destination tab has no cached data yet. */
  const tabNeedsSkeletonRef = useRef<(tab: string) => boolean>(() => true);

  const clearTabTimers = useCallback(() => {
    if (tabSkeletonTimer.current) clearTimeout(tabSkeletonTimer.current);
    if (tabHandoffTimer.current) clearTimeout(tabHandoffTimer.current);
    tabSkeletonTimer.current = null;
    tabHandoffTimer.current = null;
  }, []);

  // Keep tab in sync when the Product Tour (or shareable links) change `?tab=`.
  // IMPORTANT: depend on searchParams only - including indicatorTab here undoes
  // optimistic clicks until the deferred router.replace lands (felt like ~2s lag).
  useEffect(() => {
    const fromUrl = normalizeDetectionTab(searchParams.get("tab"));
    if (!fromUrl) return;

    if (pendingRouteTab.current) {
      if (fromUrl === pendingRouteTab.current) {
        // Our replace landed - state already matches.
        pendingRouteTab.current = null;
        return;
      }
      // External navigation (tour / back / deep link) won - abort optimism.
      pendingRouteTab.current = null;
      clearTabTimers();
    }

    clearTabTimers();
    setIndicatorTab(fromUrl);
    setActiveTab(fromUrl);
    setPendingTab(null);
    try { sessionStorage.setItem(TAB_STORAGE_KEY, fromUrl); } catch { /* ignore */ }
  }, [searchParams, clearTabTimers]);

  useEffect(() => () => clearTabTimers(), [clearTabTimers]);

  const commitTabRoute = useCallback((tab: string) => {
    try { sessionStorage.setItem(TAB_STORAGE_KEY, tab); } catch { /* ignore */ }
    const params = new URLSearchParams(searchParams.toString());
    // Accept legacy ?tab=live as already matching alerts.
    const urlTab = normalizeDetectionTab(params.get("tab"));
    if (urlTab === tab) return;
    params.set("tab", tab);
    router.replace(`/detection?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  const handleTabChange = useCallback((tab: string | null) => {
    if (!tab || tab === indicatorTab) return;
    clearTabTimers();
    pendingRouteTab.current = tab;

    // Phase 1 - tab chrome + enable queries (cache resolves synchronously in this flush).
    flushSync(() => {
      setIndicatorTab(tab);
      setPendingTab(null);
      setActiveTab(tab);
    });

    // Phase 2 - skeleton only on cold load; cached revisits skip it to avoid flash.
    // Keep pendingRouteTab until searchParams confirms (don't clear on cache hit).
    tabSkeletonTimer.current = setTimeout(() => {
      tabSkeletonTimer.current = null;
      tabTransitionStartedAt.current = Date.now();
      if (tabNeedsSkeletonRef.current(tab)) {
        flushSync(() => {
          setPendingTab(tab);
        });
      }
      commitTabRoute(tab);
    }, TAB_SKELETON_DELAY_MS);
  }, [indicatorTab, clearTabTimers, commitTabRoute]);
  // Restore the tab from sessionStorage after mount (URL tab still wins).
  useEffect(() => {
    const fromUrl = searchParams.get("tab");
    if (!fromUrl) {
      try {
        const stored = sessionStorage.getItem(TAB_STORAGE_KEY);
        const normalized = normalizeDetectionTab(stored);
        if (normalized) {
          setIndicatorTab(normalized);
          setActiveTab(normalized);
        }
      } catch { /* sessionStorage unavailable */ }
    }
    // Mount-only restore; searchParams read intentionally for initial URL tab check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Desktop is the map-first layout; below `sm` the page keeps its stacked layout.
  const isMobile = useMediaQuery("(max-width: 48em)") === true;
  const filters = useDetectionFilters({ agentDeepLinkPath: "/detection", defaultDate: DEFAULT_DATE });
  useDetectionUrlSync(filters);
  const {
    country: selectedCountry,
    regionId: selectedRegionId,
    date: selectedDate,
    severities: activeSeverities,
    setSeverities: setActiveSeverities,
    typeFilters: selectedTypeFilters,
    setTypeFilters: setSelectedTypeFilters,
    hierarchy,
    expandedTypeCodes,
    sources: activeSources,
    setSources: setActiveSources,
    boundaryLevel,
    setBoundaryLevel,
    teamCountries,
    scopeReady,
    getLocationId,
    getCenter,
    getZoom,
    teamId: activeTeamId,
    selectedLocationId,
    multiLocIds,
    countryLocationId,
    locIds,
    locationsReady,
    fromIso,
    effectiveTo,
    severityMin,
    severityMax,
    snapshotTime,
    refreshSnapshot,
    filter: sharedFilter,
    filterKey,
  } = filters;
  const lastFocusedCountry = useLastFocusedCountry(selectedCountry);

  const [createModalOpened, { open: openCreateModal, close: closeCreateModal }] = useDisclosure(false);

  const selectedCountryId = useMemo(
    () => (selectedCountry !== ALL_COUNTRIES ? getLocationId(selectedCountry) : null),
    [selectedCountry, getLocationId],
  );
  const isGlobalBrowse = selectedCountry === ALL_COUNTRIES;
  const scopedCountryIds = useMemo(() => teamCountries.map((c) => c.id), [teamCountries]);
  const globalCountryIds = scopedCountryIds.length > 0 ? scopedCountryIds : undefined;
  const boundariesReady = isGlobalBrowse ? scopeReady : !!selectedCountryId;
  const scopeCountryIsos = useMemo(
    () =>
      isGlobalBrowse
        ? teamCountries
            .map((c) => isoForCountryName(c.name))
            .filter((iso): iso is string => !!iso)
        : [],
    [isGlobalBrowse, teamCountries],
  );

  // Country outline for the map highlight, keyed off whichever country is
  // actually selected rather than a fixed one.
  const focusCountryL0Query = api.locations.getById.useQuery(
    { id: selectedCountryId! },
    { enabled: !!selectedCountryId, staleTime: Infinity, refetchOnWindowFocus: false },
  );
  const focusCountryGeometry = focusCountryL0Query.data?.geometry ?? undefined;

  const a0BoundaryQuery = api.locations.getAdminBoundaries.useQuery(
    { level: 0, countryIds: globalCountryIds },
    { enabled: boundaryLevel === "A0" && isGlobalBrowse && scopeReady, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const a1BoundaryQuery = api.locations.getAdminBoundaries.useQuery(
    isGlobalBrowse
      ? { level: 1, countryIds: globalCountryIds }
      : { level: 1, countryId: selectedCountryId ?? undefined },
    { enabled: boundaryLevel === "A1" && boundariesReady, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const a2BoundaryQuery = api.locations.getAdminBoundaries.useQuery(
    isGlobalBrowse
      ? { level: 2, countryIds: globalCountryIds }
      : { level: 2, countryId: selectedCountryId ?? undefined },
    { enabled: boundaryLevel === "A2" && boundariesReady, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const adminBoundaries = useMemo(() => {
    // Picked places are outlined by fitBoundsGeometry instead.
    if (locIds.length > 0) return [];
    if (boundaryLevel === "A0" && isGlobalBrowse) return a0BoundaryQuery.data ?? [];
    if (boundaryLevel === "A1") return a1BoundaryQuery.data ?? [];
    if (boundaryLevel === "A2") return a2BoundaryQuery.data ?? [];
    return [];
  }, [locIds.length, boundaryLevel, isGlobalBrowse, a0BoundaryQuery.data, a1BoundaryQuery.data, a2BoundaryQuery.data]);
  const adminBoundaryLevel =
    boundaryLevel === "A0" ? 0 : boundaryLevel === "A1" ? 1 : boundaryLevel === "A2" ? 2 : undefined;
  const mapboxAdmin1Isos = useMemo(
    () =>
      boundaryLevel === "A1" && isGlobalBrowse && a1BoundaryQuery.isSuccess
        ? scopeIsosMissingPaintableBoundaries(
            teamCountries.map((c) => ({ id: c.id, iso: isoForCountryName(c.name) })),
            a1BoundaryQuery.data ?? [],
          )
        : [],
    [boundaryLevel, isGlobalBrowse, teamCountries, a1BoundaryQuery.isSuccess, a1BoundaryQuery.data],
  );

  // The map frames (and outlines) the picked states and districts together.
  const placeQueries = api.useQueries((q) =>
    locIds.map((id) => q.locations.getById({ id }, { staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false })),
  );
  const placeGeometryKey = placeQueries.map((r) => r.dataUpdatedAt).join(",");
  const fitBoundsGeometry = useMemo(() => {
    if (locIds.length === 0) return null;
    const geometries = placeQueries.map((r) => r.data?.geometry ?? null);
    if (geometries.some((g) => g == null)) return null;
    return locIds.length === 1 ? geometries[0] : combineGeometries(geometries);
    // `placeGeometryKey` changes whenever one of the geometries arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locIds, placeGeometryKey]);

  // ── Per-feed sort state ────────────────────────────────────────────────────
  const [eventsSort, setEventsSort] = useState<EventFeedSort>("newest");
  const [alertsSort, setAlertsSort] = useState<AlertSortOrder>("newest");
  const [signalsSort, setSignalsSort] = useState<SignalSortOrder>("newest");

  // Write detection nav context for event/signal page prev/next navigation.
  // Wait until locationId is resolved - writing null would make detail arrow
  // nav query an unfiltered (all-countries) list.
  // Several picked places travel as the country here; the exact feed order is
  // saved separately below, so detail navigation still follows the list.
  const contextLocationId = selectedLocationId ?? countryLocationId;
  useEffect(() => {
    if (!contextLocationId) return;
    writeDetectionNavContext({
      teamId: activeTeamId,
      locationId: contextLocationId,
      country: selectedCountry,
      from: fromIso,
      to: effectiveTo,
      severityMin,
      severityMax,
      eventTypes: expandedTypeCodes ?? undefined,
      orderBy: EVENT_ORDER_MAP[eventsSort],
      signalOrderBy: SIGNAL_ORDER_MAP[signalsSort],
      sourceNames: activeSources ? [...activeSources] : undefined,
    });
  }, [activeTeamId, contextLocationId, selectedCountry, fromIso, effectiveTo, severityMin, severityMax, expandedTypeCodes?.join(","), eventsSort, signalsSort, activeSources]);

  // The same scope, as the CLEAR Agent's Current view (identifiers only).
  useAgentCurrentView(
    contextLocationId
      ? {
          filters: detectionFiltersForAgent({
            teamId: activeTeamId,
            locationId: contextLocationId,
            country: selectedCountry,
            from: fromIso,
            to: effectiveTo,
            severityMin,
            severityMax,
            eventTypes: expandedTypeCodes ?? undefined,
            orderBy: EVENT_ORDER_MAP[eventsSort],
            sourceNames: activeSources ? [...activeSources] : undefined,
          }),
        }
      : null,
  );

  // ── Per-feed accumulated items + offset ───────────────────────────────────
  const [eventsItems, setEventsItems] = useState<GqlEvent[]>([]);
  const [eventsOffset, setEventsOffset] = useState(0);
  const [eventsTotalCount, setEventsTotalCount] = useState(0);
  const [eventsHasMore, setEventsHasMore] = useState(false);
  const eventsAppending = useRef(false);
  // Incremented on every reset so the React Query cache key always changes,
  // guaranteeing eventsQuery.data changes and the accumulation effect fires
  // even when offset stays 0 and staleTime would otherwise return a cached ref.
  const [eventsVersion, setEventsVersion] = useState(0);

  const [alertsItems, setAlertsItems] = useState<GqlAlert[]>([]);
  const [alertsOffset, setAlertsOffset] = useState(0);
  const [alertsTotalCount, setAlertsTotalCount] = useState(0);
  const [alertsHasMore, setAlertsHasMore] = useState(false);
  const alertsAppending = useRef(false);
  const [alertsVersion, setAlertsVersion] = useState(0);

  const [signalsItems, setSignalsItems] = useState<GqlSignal[]>([]);
  const [signalsOffset, setSignalsOffset] = useState(0);
  const [signalsTotalCount, setSignalsTotalCount] = useState(0);
  const [signalsHasMore, setSignalsHasMore] = useState(false);
  const signalsAppending = useRef(false);
  const [signalsVersion, setSignalsVersion] = useState(0);

  // Persist the exact feed order the analyst sees so detail chevrons do not
  // depend on a second eventsPage round-trip (filter drift → empty neighbors).
  useEffect(() => {
    if (activeTab === "events" && eventsItems.length > 0) {
      writeDetectionNavEventIds(eventsItems.map((e) => e.id));
    }
  }, [activeTab, eventsItems]);

  useEffect(() => {
    if (activeTab === "alerts" && alertsItems.length > 0) {
      writeDetectionNavEventIds(alertsItems.map((a) => a.event.id));
    }
  }, [activeTab, alertsItems]);

  useEffect(() => {
    if (activeTab === "signals" && signalsItems.length > 0) {
      writeDetectionNavSignalIds(signalsItems.map((s) => s.id));
    }
  }, [activeTab, signalsItems]);

  const feedFilter = {
    ...sharedFilter,
    sourceNames: activeSources ? [...activeSources] : undefined,
  };

  // ── Main feed queries ──────────────────────────────────────────────────────
  // staleTime: Infinity prevents re-fetching on tab switch.
  // _v (version) is part of the React Query cache key, so incrementing it on
  // reset forces a fresh fetch and guarantees the accumulation effect fires
  // via a data reference change. The router schema declares it optional and
  // strips it before forwarding to GraphQL - see alerts.ts.
  const eventsQuery = api.alerts.eventsPage.useQuery(
    { ...feedFilter, orderBy: EVENT_ORDER_MAP[eventsSort], limit: PAGE_SIZE, offset: eventsOffset, _v: eventsVersion },
    { enabled: locationsReady && activeTab === "events", staleTime: Infinity },
  );
  const alertsQuery = api.alerts.alertsPage.useQuery(
    { ...feedFilter, status: "published", orderBy: ALERT_ORDER_MAP[alertsSort], limit: PAGE_SIZE, offset: alertsOffset, _v: alertsVersion },
    { enabled: locationsReady && activeTab === "alerts", staleTime: Infinity },
  );
  const signalsQuery = api.signals.signalsPage.useQuery(
    {
      teamId: activeTeamId,
      locationId: selectedLocationId ?? undefined,
      locationIds: multiLocIds,
      from: fromIso,
      to: effectiveTo,
      severityMin,
      severityMax,
      sourceNames: activeSources ? [...activeSources] : undefined,
      orderBy: SIGNAL_ORDER_MAP[signalsSort],
      limit: PAGE_SIZE,
      offset: signalsOffset,
      _v: signalsVersion,
    },
    { enabled: locationsReady && activeTab === "signals", staleTime: Infinity },
  );

  // ── Accumulation effects ───────────────────────────────────────────────────
  useEffect(() => {
    if (!eventsQuery.data) return;
    const { items, totalCount, hasMore } = eventsQuery.data;
    setEventsTotalCount(totalCount);
    setEventsHasMore(hasMore);
    if (eventsAppending.current) {
      setEventsItems((prev) => [...prev, ...items]);
      eventsAppending.current = false;
    } else {
      setEventsItems(items);
    }
  }, [eventsQuery.data]);

  useEffect(() => {
    if (!alertsQuery.data) return;
    const { items, totalCount, hasMore } = alertsQuery.data;
    setAlertsTotalCount(totalCount);
    setAlertsHasMore(hasMore);
    if (alertsAppending.current) {
      setAlertsItems((prev) => [...prev, ...items]);
      alertsAppending.current = false;
    } else {
      setAlertsItems(items);
    }
  }, [alertsQuery.data]);

  useEffect(() => {
    if (!signalsQuery.data) return;
    const { items, totalCount, hasMore } = signalsQuery.data;
    setSignalsTotalCount(totalCount);
    setSignalsHasMore(hasMore);
    if (signalsAppending.current) {
      setSignalsItems((prev) => [...prev, ...items]);
      signalsAppending.current = false;
    } else {
      setSignalsItems(items);
    }
  }, [signalsQuery.data]);

  // ── Reset effects ──────────────────────────────────────────────────────────
  // FILTER changes (filterKey): reset items. useDetectionFilters also moves
  // the snapshot, so the user sees results from the correct time range.
  // SORT changes: reset items only, keep the existing snapshotTime. This
  // ensures switching sort and switching back always queries the same dataset.
  useEffect(() => {
    eventsAppending.current = false;
    setEventsOffset(0);
    setEventsItems([]);
    setEventsVersion((v) => v + 1);
  }, [filterKey, activeSources]);

  useEffect(() => {
    eventsAppending.current = false;
    setEventsOffset(0);
    setEventsItems([]);
    setEventsVersion((v) => v + 1);
  }, [eventsSort]);

  useEffect(() => {
    alertsAppending.current = false;
    setAlertsOffset(0);
    setAlertsItems([]);
    setAlertsVersion((v) => v + 1);
  }, [filterKey, activeSources]);

  useEffect(() => {
    alertsAppending.current = false;
    setAlertsOffset(0);
    setAlertsItems([]);
    setAlertsVersion((v) => v + 1);
  }, [alertsSort]);

  useEffect(() => {
    signalsAppending.current = false;
    setSignalsOffset(0);
    setSignalsItems([]);
    setSignalsVersion((v) => v + 1);
  }, [filterKey, activeSources]);

  useEffect(() => {
    signalsAppending.current = false;
    setSignalsOffset(0);
    setSignalsItems([]);
    setSignalsVersion((v) => v + 1);
  }, [signalsSort]);

  // ── Load-more callbacks ────────────────────────────────────────────────────
  const loadMoreEvents = useCallback(() => {
    if (!eventsHasMore || eventsQuery.isFetching) return;
    eventsAppending.current = true;
    setEventsOffset((prev) => prev + PAGE_SIZE);
  }, [eventsHasMore, eventsQuery.isFetching]);

  const loadMoreAlerts = useCallback(() => {
    if (!alertsHasMore || alertsQuery.isFetching) return;
    alertsAppending.current = true;
    setAlertsOffset((prev) => prev + PAGE_SIZE);
  }, [alertsHasMore, alertsQuery.isFetching]);

  const loadMoreSignals = useCallback(() => {
    if (!signalsHasMore || signalsQuery.isFetching) return;
    signalsAppending.current = true;
    setSignalsOffset((prev) => prev + PAGE_SIZE);
  }, [signalsHasMore, signalsQuery.isFetching]);

  // ── Refresh callbacks: new snapshot + full reset ───────────────────────────
  // Each refresh bumps *Version so the React Query cache key always changes,
  // even for fixed-range presets where effectiveTo wouldn't otherwise move.
  // Without it, the eventsQuery input is byte-identical, React Query returns
  // the cached value, the accumulation effect doesn't fire, and the list
  // we just cleared above stays blank.
  const refreshEvents = useCallback(() => {
    refreshSnapshot();
    eventsAppending.current = false;
    setEventsOffset(0);
    setEventsItems([]);
    setEventsVersion((v) => v + 1);
  }, [refreshSnapshot]);

  const refreshAlerts = useCallback(() => {
    refreshSnapshot();
    alertsAppending.current = false;
    setAlertsOffset(0);
    setAlertsItems([]);
    setAlertsVersion((v) => v + 1);
  }, [refreshSnapshot]);

  const refreshSignals = useCallback(() => {
    refreshSnapshot();
    signalsAppending.current = false;
    setSignalsOffset(0);
    setSignalsItems([]);
    setSignalsVersion((v) => v + 1);
  }, [refreshSnapshot]);

  // ── "New items" polls: lightweight queries with from=snapshotTime ──────────
  // Only the active tab polls so we don't waste bandwidth on hidden tabs.
  // These spread the same filter shape as the main queries so the count
  // reflects what refresh will actually load - otherwise the banner can show
  // "100 new events" while a Critical-only filter would load 0.
  const eventsNewQuery = api.alerts.eventsPage.useQuery(
    {
      ...feedFilter,
      from: snapshotTime,
      limit: 1,
      orderBy: "LAST_SIGNAL_DESC",
    },
    { enabled: locationsReady && activeTab === "events", refetchInterval: 60_000, staleTime: 0 },
  );
  const alertsNewQuery = api.alerts.alertsPage.useQuery(
    {
      ...feedFilter,
      status: "published",
      from: snapshotTime,
      limit: 1,
      orderBy: "CREATED_DESC",
    },
    { enabled: locationsReady && activeTab === "alerts", refetchInterval: 60_000, staleTime: 0 },
  );
  const signalsNewQuery = api.signals.signalsPage.useQuery(
    {
      teamId: activeTeamId,
      locationId: selectedLocationId ?? undefined,
      locationIds: multiLocIds,
      severityMin,
      severityMax,
      sourceNames: activeSources ? [...activeSources] : undefined,
      from: snapshotTime,
      limit: 1,
      orderBy: "PUBLISHED_DESC",
    },
    { enabled: locationsReady && activeTab === "signals", refetchInterval: 60_000, staleTime: 0 },
  );

  const eventsNewCount = eventsNewQuery.data?.totalCount ?? 0;
  const alertsNewCount = alertsNewQuery.data?.totalCount ?? 0;
  const signalsNewCount = signalsNewQuery.data?.totalCount ?? 0;

  // ── History tab - paginated per source, all three sources accumulated ──────
  const historyFeed = useHistoryFeed(sharedFilter, {
    enabled: locationsReady && activeTab === "history",
    resetKey: filterKey,
  });
  const historyInitialLoading = historyFeed.loading;

  // Every page of a feed is its own React Query cache key (offset is part of
  // it), so `isLoading` flips to true again for each lazy-loaded page. Only
  // the first page should drive the header spinner, the "..." count and the
  // list skeleton; otherwise a client-side search that keeps the sentinel in
  // view makes the whole page blink on every appended page.
  const eventsInitialLoading = eventsQuery.isLoading && eventsOffset === 0;
  const alertsInitialLoading = alertsQuery.isLoading && alertsOffset === 0;
  const signalsInitialLoading = signalsQuery.isLoading && signalsOffset === 0;

  const { eventTypes: _eventTypes, ...sourceScope } = sharedFilter;
  const sourceStatsQuery = api.alerts.entityStats.useQuery(
    { entity: "signal", groupBy: "type", ...sourceScope },
    { enabled: locationsReady && activeTab !== "history", staleTime: 60_000, refetchOnWindowFocus: false, placeholderData: keepPreviousData },
  );
  const sourceBuckets = sourceStatsQuery.data?.buckets;

  const allSources = useMemo(() => {
    if (sourceBuckets) return [...new Set([...sourceBuckets.map((b) => b.key), ...(activeSources ?? [])])].sort();
    const s = new Set<string>();
    alertsItems.forEach((a) => a.event.signals.forEach((sig) => s.add(sig.source.name)));
    eventsItems.forEach((e) => e.signals.forEach((sig) => s.add(sig.source.name)));
    signalsItems.forEach((sig) => s.add(sig.source.name));
    return [...s].sort();
  }, [sourceBuckets, activeSources, alertsItems, eventsItems, signalsItems]);

  const focusCountryPCode = resolveCountryConfig(selectedCountry)?.pCode;
  const focusCountryName =
    selectedCountry && selectedCountry !== ALL_COUNTRIES ? selectedCountry : undefined;

  const clipToRegion = useCallback((markers: CrisisMarker[]): CrisisMarker[] => {
    const countryBbox =
      locIds.length === 0 && selectedCountry !== ALL_COUNTRIES
        ? staticCountryBounds(selectedCountry)
        : null;
    const scopeIds = multiLocIds ?? (selectedLocationId ? [selectedLocationId] : []);
    if (scopeIds.length === 0 && !countryBbox) return markers;
    const matches = (mk: CrisisMarker, id: string | null) =>
      markerMatchesLocationScope({
        locationId: mk.locationId,
        ancestorIds: mk.ancestorIds,
        region: mk.region,
        lng: mk.lng,
        lat: mk.lat,
        selectedLocationId: id,
        selectedLocationName:
          selectedCountry !== ALL_COUNTRIES ? selectedCountry : null,
        countryBbox,
      });
    return markers.filter((mk) => (scopeIds.length > 0 ? scopeIds.some((id) => matches(mk, id)) : matches(mk, null)));
  }, [selectedLocationId, multiLocIds, locIds.length, selectedCountry]);

  const mapMarkers: MapMarker[] = useMemo(() => clipToRegion(alertsToMarkers(alertsItems)), [alertsItems, clipToRegion]);
  const eventMapMarkers: MapMarker[] = useMemo(() => clipToRegion(eventsToMarkers(eventsItems)), [eventsItems, clipToRegion]);
  const signalMapMarkers: MapMarker[] = useMemo(() => clipToRegion(signalsToMarkers(signalsItems)), [signalsItems, clipToRegion]);

  const { center: mapCenter, zoom: mapZoom } = useMemo(
    () =>
      browseMapCamera({
        selectedCountry,
        lastFocusedCountry,
        getCenter,
        getZoom,
      }),
    [selectedCountry, lastFocusedCountry, getCenter, getZoom],
  );

  // Keep skeleton gate fresh after each render (incl. flushSync after setActiveTab).
  tabNeedsSkeletonRef.current = (tab: string) => {
    if (!locationsReady) return true;
    switch (tab) {
      case "alerts":
        return alertsInitialLoading;
      case "events":
        return eventsInitialLoading;
      case "signals":
        return signalsInitialLoading;
      case "history":
        return historyInitialLoading;
      default:
        return true;
    }
  };

  const pendingTabLoading =
    pendingTab === "alerts"
      ? alertsInitialLoading
      : pendingTab === "events"
        ? eventsInitialLoading
        : pendingTab === "signals"
          ? signalsInitialLoading
          : pendingTab === "history"
            ? historyInitialLoading
            : false;

  // Phase 3 - hand off skeleton → real panel when data is ready (URL already updated in phase 2).
  useEffect(() => {
    if (!pendingTab || pendingTab !== activeTab) return;

    if (tabHandoffTimer.current) clearTimeout(tabHandoffTimer.current);

    const finish = () => {
      tabHandoffTimer.current = null;
      pendingRouteTab.current = null;
      setPendingTab(null);
    };

    if (pendingTabLoading || !locationsReady) {
      tabHandoffTimer.current = setTimeout(finish, 1600);
      return () => {
        if (tabHandoffTimer.current) clearTimeout(tabHandoffTimer.current);
      };
    }

    const elapsed = Date.now() - tabTransitionStartedAt.current;
    const wait = Math.max(16, 80 - elapsed);
    tabHandoffTimer.current = setTimeout(finish, wait);
    return () => {
      if (tabHandoffTimer.current) clearTimeout(tabHandoffTimer.current);
    };
  }, [pendingTab, activeTab, pendingTabLoading, locationsReady]);

  if (!isMobile) {
    const activeNew = activeTab === "alerts" ? alertsNewQuery : activeTab === "signals" ? signalsNewQuery : eventsNewQuery;
    return (
      <>
        <MapFirstView
          filters={filters}
          sourceBuckets={sourceBuckets}
          title={t("header.title")}
          tab={indicatorTab}
          onTabChange={handleTabChange}
          alerts={{
            items: alertsItems,
            loading: alertsInitialLoading,
            isFetchingMore: alertsQuery.isFetching && alertsAppending.current,
            hasMore: alertsHasMore,
            total: alertsTotalCount,
            scopeTotal: alertsQuery.data?.totalCount ?? null,
            newCount: alertsNewCount,
            onLoadMore: loadMoreAlerts,
            onRefresh: refreshAlerts,
            sort: alertsSort,
            onSortChange: setAlertsSort,
          }}
          events={{
            items: eventsItems,
            loading: eventsInitialLoading,
            isFetchingMore: eventsQuery.isFetching && eventsAppending.current,
            hasMore: eventsHasMore,
            total: eventsTotalCount,
            scopeTotal: eventsQuery.data?.totalCount ?? null,
            newCount: eventsNewCount,
            onLoadMore: loadMoreEvents,
            onRefresh: refreshEvents,
            sort: eventsSort,
            onSortChange: setEventsSort,
          }}
          signals={{
            items: signalsItems,
            loading: signalsInitialLoading,
            isFetchingMore: signalsQuery.isFetching && signalsAppending.current,
            hasMore: signalsHasMore,
            total: signalsTotalCount,
            scopeTotal: signalsQuery.data?.totalCount ?? null,
            newCount: signalsNewCount,
            onLoadMore: loadMoreSignals,
            onRefresh: refreshSignals,
            sort: signalsSort,
            onSortChange: setSignalsSort,
          }}
          history={pendingTab === "history" ? <DetectionTabContentSkeleton tab="history" /> : <HistoryTab {...historyFeed} />}
          updatedAt={activeNew.dataUpdatedAt || null}
          onCreateSignal={openCreateModal}
          focusCountryPCode={focusCountryPCode}
          focusCountryName={focusCountryName}
          focusCountryGeometry={focusCountryGeometry}
          center={mapCenter}
          zoom={mapZoom}
          markers={{ alerts: mapMarkers, events: eventMapMarkers, signals: signalMapMarkers }}
          fitBoundsGeometry={fitBoundsGeometry}
          adminBoundaries={adminBoundaries}
          adminBoundaryLevel={adminBoundaryLevel}
          scopeCountryIsos={scopeCountryIsos}
          mapboxAdmin1Isos={mapboxAdmin1Isos}
          boundaryLevel={boundaryLevel}
          onBoundaryLevelChange={setBoundaryLevel}
          countryLocationId={selectedCountryId}
        />
        <CreateSignalModal opened={createModalOpened} onClose={closeCreateModal} />
      </>
    );
  }

  return (
    <Box>
      <PageHeader
        title={t("header.title")}
        subtitle={t("header.title")}
        breadcrumbs={["CLEAR", t("header.breadcrumb")]}
        loading={eventsInitialLoading || alertsInitialLoading}
      >
        <Box data-tour="detection-filters">
        <FilterBar
          country={selectedCountry}
          onCountryChange={filters.onCountryChange}
          countries={filters.countryOptions}
          regionsContent={
            <RegionPicker
              states={filters.regionStates}
              value={selectedRegionId}
              onChange={filters.onRegionChange}
              label={t("filters.region")}
            />
          }
          date={selectedDate}
          onDateChange={filters.onDateChange}
          dateOptions={filters.dateOptions}
        >
          <DetectionFilterPopover
            severities={activeSeverities}
            onSeveritiesChange={setActiveSeverities}
            typeFilters={selectedTypeFilters}
            onTypeFiltersChange={setSelectedTypeFilters}
            hierarchy={hierarchy}
            sourceOptions={allSources}
            sourceOptionsComplete={activeTab === "signals"}
            sources={activeSources}
            onSourcesChange={setActiveSources}
          />
        </FilterBar>
        </Box>
        <Group gap={8} data-tour="detection-create">
          <Button
            size="xs"
            leftSection={<IconPlus size={14} />}
            onClick={openCreateModal}
            style={{ background: "#E85D3D", borderColor: "#E85D3D", fontSize: 13 }}
          >
            {t("actions.createSignal")}
          </Button>
        </Group>
      </PageHeader>

      <Box px={{ base: 12, sm: 24 }} py={{ base: 16, sm: 24 }}>
        <Tabs
          value={indicatorTab}
          onChange={handleTabChange}
          mb={{ base: 16, sm: 24 }}
          classNames={{
            tab: detectionTabsStyles.tab,
            list: detectionTabsStyles.list,
          }}
        >
          <Tabs.List data-tour="detection-tabs" style={{ position: "relative", display: "flex", width: "100%" }}>
            <Tabs.Tab value="alerts" data-tour="detection-tab-alerts">{t("tabs.alerts")}</Tabs.Tab>
            <Tabs.Tab value="events" data-tour="detection-tab-events">{t("tabs.events")}</Tabs.Tab>
            <Tabs.Tab value="signals">{t("tabs.signals")}</Tabs.Tab>
            <Tabs.Tab value="history">{t("tabs.history")}</Tabs.Tab>
            <Box
              className={detectionTabsStyles.indicator}
              style={{
                // Equal slots; geometry follows the visible tab count so the
                // underline stays aligned whether or not ground is shown.
                width: `${100 / DETECTION_TABS.length}%`,
                left: `${(Math.max(DETECTION_TABS.indexOf(indicatorTab ?? "alerts"), 0) * 100) / DETECTION_TABS.length}%`,
              }}
            />
          </Tabs.List>
        </Tabs>

        {pendingTab ? (
          <DetectionTabContentSkeleton tab={pendingTab} />
        ) : (
          <>
            {activeTab === "alerts" && (
              <LiveAlertsTab
                alerts={alertsItems}
                alertsLoading={alertsInitialLoading}
                isFetchingMore={alertsQuery.isFetching && alertsAppending.current}
                hasMore={alertsHasMore}
                totalCount={alertsTotalCount}
                newCount={alertsNewCount}
                sortOrder={alertsSort}
                onSortChange={setAlertsSort}
                onLoadMore={loadMoreAlerts}
                onRefresh={refreshAlerts}
                mapMarkers={mapMarkers}
                mapCenter={mapCenter}
                mapZoom={mapZoom}
                fitBoundsGeometry={fitBoundsGeometry}
                adminBoundaries={adminBoundaries}
                scopeCountryIsos={scopeCountryIsos}
                mapboxAdmin1Isos={mapboxAdmin1Isos}
                adminBoundaryLevel={adminBoundaryLevel}
                boundaryLevel={boundaryLevel}
                onBoundaryLevelChange={setBoundaryLevel}
                focusCountryPCode={focusCountryPCode}
                focusCountryName={focusCountryName}
                focusCountryGeometry={focusCountryGeometry}
                activeSeverities={activeSeverities}
                expandedTypeCodes={expandedTypeCodes}
              />
            )}

            {activeTab === "events" && (
              <EventsTab
                events={eventsItems}
                loading={eventsInitialLoading}
                isFetchingMore={eventsQuery.isFetching && eventsAppending.current}
                hasMore={eventsHasMore}
                totalCount={eventsTotalCount}
                newCount={eventsNewCount}
                sortOrder={eventsSort === "pub-desc" || eventsSort === "pub-asc" ? "newest" : eventsSort}
                onSortChange={setEventsSort}
                onLoadMore={loadMoreEvents}
                onRefresh={refreshEvents}
                mapMarkers={eventMapMarkers}
                mapCenter={mapCenter}
                mapZoom={mapZoom}
                fitBoundsGeometry={fitBoundsGeometry}
                adminBoundaries={adminBoundaries}
                scopeCountryIsos={scopeCountryIsos}
                mapboxAdmin1Isos={mapboxAdmin1Isos}
                adminBoundaryLevel={adminBoundaryLevel}
                boundaryLevel={boundaryLevel}
                onBoundaryLevelChange={setBoundaryLevel}
                focusCountryPCode={focusCountryPCode}
                focusCountryName={focusCountryName}
                focusCountryGeometry={focusCountryGeometry}
                activeSeverities={activeSeverities}
                expandedTypeCodes={expandedTypeCodes}
              />
            )}

            {activeTab === "signals" && (
              <SignalsTab
                signals={signalsItems}
                loading={signalsInitialLoading}
                isFetchingMore={signalsQuery.isFetching && signalsAppending.current}
                hasMore={signalsHasMore}
                totalCount={signalsTotalCount}
                newCount={signalsNewCount}
                sortOrder={signalsSort}
                onSortChange={setSignalsSort}
                onLoadMore={loadMoreSignals}
                onRefresh={refreshSignals}
                mapMarkers={signalMapMarkers}
                mapCenter={mapCenter}
                mapZoom={mapZoom}
                fitBoundsGeometry={fitBoundsGeometry}
                adminBoundaries={adminBoundaries}
                scopeCountryIsos={scopeCountryIsos}
                mapboxAdmin1Isos={mapboxAdmin1Isos}
                adminBoundaryLevel={adminBoundaryLevel}
                boundaryLevel={boundaryLevel}
                onBoundaryLevelChange={setBoundaryLevel}
                focusCountryPCode={focusCountryPCode}
                focusCountryName={focusCountryName}
                focusCountryGeometry={focusCountryGeometry}
                activeSeverities={activeSeverities}
                activeSources={activeSources}
              />
            )}

            {activeTab === "history" && (
              <HistoryTab {...historyFeed} />
            )}
          </>
        )}
      </Box>

      <CreateSignalModal opened={createModalOpened} onClose={closeCreateModal} />
    </Box>
  );
}

export default function DetectionPage() {
  return (
    <Suspense>
      <DetectionPageContent />
    </Suspense>
  );
}
