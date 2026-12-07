"use client";

import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useFeatureFlags } from "~/components/feature-flags-provider";
import dynamic from "next/dynamic";
import { useFormatter, useTranslations } from "next-intl";
import {
  Box,
  Text,
  Group,
  Stack,
  Select,
  Loader,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useMediaQuery } from "@mantine/hooks";
import { DisasterTypePicker } from "~/components/disaster-type-picker";
import type {
  CrisisMapApi,
  MapMarker,
  MarkerScreenPoint,
  BaseMapType,
} from "~/components/map/crisis-map";
import {
  shouldShowPointAltitude,
  type PointAltitudeResult,
} from "~/lib/map/point-altitude";
import { api } from "~/trpc/react";
import { useTeam } from "~/providers/team-provider";
import {
  ALL_COUNTRIES,
  pickerCountryOptions,
  resolveSelectedCountry,
  useTeamCountry,
} from "~/hooks/use-team-country";
import { useReportStaleCountryPick } from "~/lib/report-stale-country-pick";
import {
  type CrisisMarker,
  alertsToMarkers,
  eventsToMarkers,
  focusEventToMarkers,
  focusCrisisToMarkers,
  signalsToMarkers,
  crisesToMarkers,
  applyLocationChallengesToMarkers,
} from "./_components/map-markers-data";
import type { GqlSignalLocationChallenge } from "~/lib/types/graphql";
import { challengeErrorKey } from "~/lib/location-challenge";
import { useLocations } from "~/hooks/use-locations";
import { useLastFocusedCountry } from "~/hooks/use-last-focused-country";
import { resolveCountryConfig, shortCountryName, staticCountryBounds, WORLD_VIEW } from "~/lib/constants/country-config";
import { isoForCountryName } from "~/lib/constants/countries";
import { scopeIsosMissingPaintableBoundaries } from "~/lib/geo/country-mask";
import { MapPanelBar } from "./_components/map-panel-bar";
import {
  MapPlaceSearch,
  type MapPlaceSearchSelect,
} from "./_components/map-place-search";
import { matchPickerCountry } from "~/lib/map/geocode-lookup";
import { markerMatchesLocationScope } from "~/lib/map/marker-location-match";
import type { HierarchyLevel1 } from "~/components/disaster-type-picker";
import { MapLoadingOverlay, MapPreloader } from "./_components/map-loading-overlay";
import { MapMarkerDetail } from "./_components/map-marker-detail";
import {
  MapPanelConnectors,
  type PanelGeometry,
} from "./_components/map-panel-connectors";
import { MapFocusChip } from "./_components/map-focus-chip";
import type { DataView } from "./_components/map-layers-panel";
import type { BoundaryLevel } from "./_components/map-settings-popover";
import { entityDetailHref, MAP_FOCUS_ZOOM, mapFocusHref } from "~/lib/map-focus-href";
import {
  clearMapFocusSession,
  readMapFocusSession,
  writeMapFocusSession,
  type MapPlaceFocusSession,
} from "~/lib/map-focus-session";
import {
  asCameraPose,
  keepPreOpenRestore,
  lastDetailCloseRestore,
  mobileMarkerFocusZoom,
  type CameraPose,
  type CenterZoom,
} from "~/lib/map/marker-detail-camera";
import {
  cameraSeedForCountry,
  readMapViewState,
  writeMapViewState,
  type MapViewCamera,
  type MapViewStateV1,
} from "~/lib/map-view-state";
import {
  ALL_REGIONS,
  writeMapNavContext,
  writeMapNavEventIds,
  writeMapNavSignalIds,
} from "~/lib/map-nav-context";
import { useRouter, useSearchParams } from "next/navigation";
import { getAdjacentItem, orderByProximityTo } from "~/lib/detail-list-nav";
import { useDetailKeyboardNav } from "~/hooks/use-detail-keyboard-nav";
import {
  pickTourDemoMarker,
  TOUR_MAP_DEMO_EVENT,
  type TourMapDemoDetail,
} from "~/lib/onboarding/tour-map-demo";
import {
  blockagesHintFromMeta,
  fetchBlockagesMapCollection,
  isBlockagesUiEnabled,
} from "~/lib/map/fetch-blockages";
import { blockagesIso3ForMapScope } from "~/lib/map/blockages-countries";
import {
  seismicSignalsHintFromMeta,
  fetchSeismicSignalsMapCollection,
  isSeismicSignalsUiEnabled,
} from "~/lib/map/fetch-usgs-earthquakes";
import {
  filterSeismicMapCollection,
  seismicYearMonths,
  type SeismicMapCollection,
} from "~/lib/map/usgs-earthquakes";
import {
  SEISMIC_MAX_WINDOW_DAYS,
  seismicQueryBboxForCountry,
} from "~/lib/map/usgs-fdsn-query";
import {
  getMapPreferences,
  resolveMapPreferences,
  setMapPreferencesCookie,
} from "~/lib/map-preferences-cookie";
import { mapFiltersForAgent, useAgentCurrentView } from "~/lib/agent-current-view";
import {
  MAP_DEEP_LINK_PARAMS,
  MAP_ONE_SHOT_PARAMS,
  readMapDeepLink,
  resolveLinkScope,
  withoutDeepLink,
} from "~/lib/agent-deep-link";
import { useAgentDeepLink } from "~/components/agent/use-agent-deep-link";
import { readMapFiltersSession, writeMapFiltersSession } from "~/lib/map-filters-session";
import { useHydrated } from "~/hooks/use-hydrated";
import { ClientOnly } from "~/components/client-only";

const MAX_OPEN_PANELS = 4;

interface OpenMarkerPanel {
  marker: CrisisMarker;
  /** Null after arrow-nav until the user re-clicks a pin (fallback panel placement). */
  anchor: MarkerScreenPoint | null;
  /** FIFO age - set once when the panel is created. */
  openedAt: number;
  /** Bring-to-front order - bumped on open/focus/drag. */
  z: number;
  /**
   * Frozen proximity walk from the pin that opened/focused this panel:
   * origin first, then nearest → farthest. Stepping does not rebuild.
   */
  proximityOrderIds: number[];
}

function MapLoadingPlaceholder() {
  return (
    <Box
      w="100%"
      h="100%"
      style={{
        position: "relative",
        background: "var(--color-bg-primary)",
      }}
    >
      <MapPreloader dataView="alert" showMessages />
    </Box>
  );
}

const CrisisMap = dynamic(
  () => import("~/components/map/crisis-map").then((m) => m.CrisisMap),
  { ssr: false, loading: MapLoadingPlaceholder },
);

/* ========== Label styles ========== */
const LABEL_STYLE = { fontSize: 10, letterSpacing: "0.05em" } as const;
const INPUT_STYLE = {
  fontWeight: 600,
  fontSize: 13,
  background: "var(--map-frost-bg-muted)",
  backdropFilter: "var(--map-frost-blur)",
  WebkitBackdropFilter: "var(--map-frost-blur)",
  border: "1px solid var(--color-border-dark)",
  boxShadow: "var(--shadow-sm)",
} as const;

function FilterLabel({ children }: { children: string }) {
  return (
    <Text size="xs" c="var(--color-text-muted)" tt="uppercase" style={LABEL_STYLE}>
      {children}
    </Text>
  );
}

function MapPageContent() {
  const t = useTranslations("map");
  const format = useFormatter();
  const isMobile = useMediaQuery("(max-width: 48em)");
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlFocusEventId = searchParams.get("event");
  const urlFocusSignalId = searchParams.get("signal");
  // Crises are hidden while they are redesigned (Ticket #1246): with the
  // `crisis` flag off, ?crisis= and a remembered crisis focus are ignored.
  // Until flags load, keep the link, so the initial state is right when the
  // flag is on; it drops once flags say off.
  const { flags: featureFlags, isLoading: featureFlagsLoading } = useFeatureFlags();
  const crisisEnabled = featureFlags.crisis ?? false;
  const crisisAllowed = crisisEnabled || featureFlagsLoading;
  const urlFocusCrisisId = crisisAllowed ? searchParams.get("crisis") : null;
  // An Agent navigation deep link (?countryId&regionId&timeframe) sets the
  // filters for this visit only, ahead of stored state and any remembered
  // focus; the user changing the country drops it.
  const mapDeepLink = useMemo(() => readMapDeepLink(searchParams), [searchParams]);
  const hasMapDeepLink = mapDeepLink.countryId !== undefined;
  /**
   * Session camera restore. Kept even for solo-focus deep links so Full Map
   * can land on the last pose, then fly to the focused entity (#582).
   */
  const [restoredView] = useState<MapViewStateV1 | null>(() => {
    if (typeof window === "undefined") return null;
    return readMapViewState();
  });
  /**
   * Session-restore seed for center/zoom props. Cleared on country/region
   * change, or after the guided focus fly starts. Never updated from live
   * pans - that re-triggered flyTo and made drag/tilt feel staggered.
   */
  const [cameraSeed, setCameraSeed] = useState<MapViewCamera | null>(
    () => cameraSeedForCountry(restoredView, restoredView?.country ?? null),
  );
  /** After restore, fly once to the deep-linked focus marker. */
  const [pendingFocusFly, setPendingFocusFly] = useState(
    () => !!(urlFocusEventId || urlFocusSignalId || urlFocusCrisisId),
  );
  const [pendingRestoreMarkerIds, setPendingRestoreMarkerIds] = useState<number[]>(
    () => restoredView?.openMarkerIds ?? [],
  );
  /** Block session writes until marker reopen finishes (avoids wiping openMarkerIds). */
  const [restoreReady, setRestoreReady] = useState(
    () => !restoredView || (restoredView.openMarkerIds.length === 0),
  );
  // Local dismiss so clearing solo focus swaps to browse markers immediately
  // without waiting on the soft URL replace (and without remounting the page).
  const [focusDismissed, setFocusDismissed] = useState(false);
  /** Place lookup chip (same family as solo-focus chip; does not solo-filter markers). */
  const [placeFocus, setPlaceFocus] = useState<MapPlaceFocusSession | null>(() => {
    if (typeof window === "undefined") return null;
    if (urlFocusEventId || urlFocusSignalId || urlFocusCrisisId) return null;
    if (hasMapDeepLink) return null; // the Agent's scope wins over a remembered place
    const session = readMapFocusSession();
    return session?.kind === "place" ? session : null;
  });
  /** Place/coordinate search target — same camera path as markerFocus, no panel. */
  const [placeLookup, setPlaceLookup] = useState<{ lng: number; lat: number; zoom: number } | null>(
    () =>
      placeFocus
        ? { lng: placeFocus.center[0], lat: placeFocus.center[1], zoom: placeFocus.zoom }
        : null,
  );
  useEffect(() => {
    setFocusDismissed(false);
    setPendingFocusFly(
      !!(urlFocusEventId || urlFocusSignalId || urlFocusCrisisId),
    );
  }, [urlFocusEventId, urlFocusSignalId, urlFocusCrisisId]);
  const focusEventId = focusDismissed ? null : urlFocusEventId;
  const focusSignalId = focusDismissed ? null : urlFocusSignalId;
  const focusCrisisId = focusDismissed ? null : urlFocusCrisisId;
  const focusEntityId = focusEventId ?? focusSignalId ?? focusCrisisId;

  // Bare `/map` (Map tab): re-apply in-session entity focus so the chip survives.
  const reapplyFocusKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (urlFocusEventId || urlFocusSignalId || urlFocusCrisisId) {
      reapplyFocusKeyRef.current = null;
      return;
    }
    if (focusDismissed) return;
    // An Agent deep link names the scope to show; don't swap it for an
    // earlier in-session focus.
    if (hasMapDeepLink) return;
    const session = readMapFocusSession();
    if (!session || session.kind === "place") return;
    if (session.kind === "crisis" && !crisisAllowed) return;
    const key = `${session.kind}:${session.id}`;
    if (reapplyFocusKeyRef.current === key) return;
    reapplyFocusKeyRef.current = key;
    router.replace(mapFocusHref(session.kind, session.id), { scroll: false });
  }, [
    urlFocusEventId,
    urlFocusSignalId,
    urlFocusCrisisId,
    focusDismissed,
    hasMapDeepLink,
    crisisAllowed,
    router,
  ]);
  
  /* ---- Fetch data ---- */
  const { activeTeamId, activeTeam } = useTeam();
  const {
    countries: apiCountries,
    getRegions,
    getCenter,
    getZoom,
    getLocationId,
    getStateId,
    locationById,
    tree: locationTree,
  } = useLocations();
  const {
    countries: teamCountries,
    countryName: workingCountryName,
    setWorkingCountry,
    showCountrySelector,
    scopeReady,
  } = useTeamCountry();
  // The team scope is browser-only: render the country control as the server
  // did until hydration ends, or a fast myTeams response throws #418.
  const hydrated = useHydrated();
  
  /* ---- Core state (must precede queries that depend on it) ---- */
  const [dataView, setDataView] = useState<DataView>(() => {
    // URL params override stored preferences
    if (urlFocusSignalId) return "signal";
    if (urlFocusCrisisId) return "crisis";
    if (urlFocusEventId) return "event";
    // Read stored preference directly in initializer
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.dataView;
  });

  // A crisis view saved in preferences falls back to alerts while crises are
  // hidden (see crisisEnabled above).
  useEffect(() => {
    if (!featureFlagsLoading && !crisisEnabled && dataView === "crisis") setDataView("alert");
  }, [featureFlagsLoading, crisisEnabled, dataView]);

  /** Map load error (offline / style load failure) */
  const [mapLoadError, setMapLoadError] = useState<{ message: string; isOffline: boolean } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const handleMapLoadError = useCallback((error: { message: string; isOffline: boolean }) => {
    setMapLoadError(error);
  }, []);

  const handleRetryMapLoad = useCallback(() => {
    setMapLoadError(null);
    setRetryNonce((prev) => prev + 1);
  }, []);

  // A tile can fail before the style is up and the map still load: clear it then.
  const handleMapLoaded = useCallback(() => setMapLoadError(null), []);

  /* ---- Fetch data ---- */

  // Timeline state. Stored as "YYYY-MM"; null means "all time".
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);

  // Timeframe window. Rolling windows fetch only active (published) alerts;
  // "all" additionally pulls archived history so the timeline can scrub
  // back through past months. Default is a 30-day window - the archived
  // backlog is ~5x the published set and dominated page load time.
  const [timeframe, setTimeframe] = useState<"7d" | "30d" | "90d" | "all">("30d");

  // Compute from/to dates for server-side filtering
  const timeframeRange = useMemo(() => {
    if (timeframe === "all") return { from: undefined, to: undefined };
    const days = timeframe === "7d" ? 7 : timeframe === "30d" ? 30 : 90;
    const now = new Date();
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    return {
      from: from.toISOString(),
      to: now.toISOString(),
    };
  }, [timeframe]);

  // Full Map / focused Back: solo mode paints only the deep-linked entity
  // (event + its signals, or one signal/crisis). Skip the browse feeds.
  const isFocusMode = !!focusEntityId;

  const clearSoloFocus = useCallback(() => {
    setFocusDismissed(true);
    setPlaceFocus(null);
    setPlaceLookup(null);
    clearMapFocusSession();
    router.replace("/map", { scroll: false });
  }, [router]);

  /** Stacked place-search pills own the orange chips; hide the single place chip. */
  const [placeStackCount, setPlaceStackCount] = useState(0);
  const handlePlaceStackChange = useCallback((count: number) => {
    setPlaceStackCount(count);
  }, []);
  const clearPlaceSearch = useCallback(() => {
    setPlaceFocus(null);
    setPlaceLookup(null);
    if (!focusEntityId) clearMapFocusSession();
  }, [focusEntityId]);

  const focusEventQuery = api.events.forMapFocus.useQuery(
    { id: focusEventId! },
    { enabled: !!focusEventId, staleTime: 60_000 },
  );
  const focusSignalQuery = api.signals.get.useQuery(
    { id: focusSignalId! },
    { enabled: !!focusSignalId, staleTime: 60_000 },
  );
  const focusCrisisQuery = api.crises.get.useQuery(
    { id: focusCrisisId! },
    { enabled: !!focusCrisisId, staleTime: 60_000 },
  );

  const focusFilterLabel = useMemo(() => {
    if (focusEventId) {
      return focusEventQuery.data?.title?.trim() || t("timeline.focusFallbackEvent");
    }
    if (focusSignalId) {
      return focusSignalQuery.data?.title?.trim() || t("timeline.focusFallbackSignal");
    }
    if (focusCrisisId) {
      return focusCrisisQuery.data?.title?.trim() || t("timeline.focusFallbackCrisis");
    }
    if (placeFocus) return placeFocus.label;
    return null;
  }, [
    focusEventId,
    focusSignalId,
    focusCrisisId,
    placeFocus,
    focusEventQuery.data,
    focusSignalQuery.data,
    focusCrisisQuery.data,
    t,
  ]);

  // Where the focus chip's label leads: back to the detail page the map was
  // opened from (#1714). Place focus has no detail page.
  const focusDetail = useMemo(() => {
    if (focusEventId) {
      return { href: entityDetailHref("event", focusEventId), linkLabel: t("timeline.openFocusEvent") };
    }
    if (focusSignalId) {
      return { href: entityDetailHref("signal", focusSignalId), linkLabel: t("timeline.openFocusSignal") };
    }
    if (focusCrisisId) {
      return { href: entityDetailHref("crisis", focusCrisisId), linkLabel: t("timeline.openFocusCrisis") };
    }
    return null;
  }, [focusEventId, focusSignalId, focusCrisisId, t]);

  // Persist active focus so Map tab / Analysis can round-trip without wiping.
  useEffect(() => {
    if (focusDismissed) return;
    if (focusCrisisId) {
      writeMapFocusSession({
        kind: "crisis",
        id: focusCrisisId,
        ...(focusFilterLabel ? { label: focusFilterLabel } : {}),
      });
      return;
    }
    if (focusEventId) {
      writeMapFocusSession({
        kind: "event",
        id: focusEventId,
        ...(focusFilterLabel ? { label: focusFilterLabel } : {}),
      });
      return;
    }
    if (focusSignalId) {
      writeMapFocusSession({
        kind: "signal",
        id: focusSignalId,
        ...(focusFilterLabel ? { label: focusFilterLabel } : {}),
      });
      return;
    }
    if (placeFocus) {
      writeMapFocusSession(placeFocus);
    }
  }, [
    focusDismissed,
    focusCrisisId,
    focusEventId,
    focusSignalId,
    placeFocus,
    focusFilterLabel,
  ]);

  // Fetch data for active view ONLY (no parallel loading). Disabled in focus mode.
  // teamId is what actually enforces the team's location scope: the backend
  // ANDs in that team's locations (expanded to descendants). Without it the
  // full global dataset reaches the browser and the country picker below is
  // only cosmetic.
  const alertsQuery = api.alerts.alertsForMap.useQuery(
    {
      includeDummy: true,
      activeOnly: timeframe !== "all",
      from: timeframeRange.from,
      to: timeframeRange.to,
      teamId: activeTeamId,
    },
    { enabled: !isFocusMode && dataView === "alert", placeholderData: (prev) => prev },
  );
  const eventsQuery = api.alerts.eventsForMap.useQuery(
    {
      includeDummy: true,
      from: timeframeRange.from,
      to: timeframeRange.to,
      teamId: activeTeamId ?? undefined,
    },
    { enabled: !isFocusMode && dataView === "event", placeholderData: (prev) => prev },
  );
  const crisesQuery = api.alerts.getCrises.useQuery(
    undefined,
    { enabled: !isFocusMode && dataView === "crisis", placeholderData: (prev) => prev },
  );
  const signalsListQuery = api.signals.forMap.useQuery(
    {
      includeDummy: true,
      from: timeframeRange.from,
      to: timeframeRange.to,
      // Do not pass teamId. Team location scope dropped Observe pins whose
      // geometry is a monument point (no catalog ancestors) or an @ city the
      // team list did not enumerate. Country/region filtering stays client-side.
    },
    {
      enabled: !isFocusMode && dataView === "signal",
      staleTime: 0,
      refetchOnMount: "always",
      placeholderData: (prev) => prev,
    },
  );
  const locationChallengesQuery = api.locationChallenge.listForMap.useQuery(
    { teamId: activeTeamId ?? undefined, status: "consideration" },
    { enabled: dataView === "signal", staleTime: 60_000 },
  );
  const hierarchyQuery = api.alerts.getDisasterTypeHierarchy.useQuery(undefined, {
    staleTime: Infinity, refetchOnWindowFocus: false,
  });
  const hierarchy: HierarchyLevel1[] = hierarchyQuery.data ?? [];
  const utils = api.useUtils();
  const tChallenge = useTranslations("locationChallenge");
  const tToasts = useTranslations("common.toasts");

  /**
   * Place-on-map Location correction draft (started from challenge modal).
   * Visual ghost pin is merged into markers before clear-api persists.
   */
  const [locationCorrectionDraft, setLocationCorrectionDraft] = useState<{
    signalId: string;
    sourceMarkerId: number;
    phase: "picking" | "placed";
    note?: string;
    draftLat?: number;
    draftLng?: number;
    submitting?: boolean;
  } | null>(null);
  /** Local dual-pin overlay when submit succeeds visually but API is not shipped yet. */
  const [localCorrections, setLocalCorrections] = useState<
    Record<string, { lng: number; lat: number; name?: string; note?: string }>
  >({});
  /** Local bare Location challenge (no proposed point) before clear-api ships. */
  const [localBareChallenges, setLocalBareChallenges] = useState<
    Record<string, { note?: string }>
  >({});

  const submitLocationCorrection = api.locationChallenge.submit.useMutation();

  const handleUnavailableChallengeQueue = useCallback(
    (payload: {
      signalId: string;
      note?: string;
      proposedLat?: number;
      proposedLng?: number;
      proposedName?: string;
    }) => {
      const hasPoint =
        payload.proposedLat != null && payload.proposedLng != null;
      if (hasPoint) {
        setLocalCorrections((prev) => ({
          ...prev,
          [payload.signalId]: {
            lng: payload.proposedLng!,
            lat: payload.proposedLat!,
            name: payload.proposedName,
            note: payload.note,
          },
        }));
        setLocalBareChallenges((prev) => {
          if (!(payload.signalId in prev)) return prev;
          const next = { ...prev };
          delete next[payload.signalId];
          return next;
        });
        return;
      }
      setLocalBareChallenges((prev) => ({
        ...prev,
        [payload.signalId]: { note: payload.note },
      }));
    },
    [],
  );

  const signalChallengesForMap = useMemo((): GqlSignalLocationChallenge[] => {
    const bySignal = new Map<string, GqlSignalLocationChallenge>();
    for (const c of locationChallengesQuery.data ?? []) {
      bySignal.set(c.signalId, c);
    }
    for (const [signalId, bare] of Object.entries(localBareChallenges)) {
      if (bySignal.has(signalId)) continue;
      bySignal.set(signalId, {
        id: `local-bare-${signalId}`,
        signalId,
        status: "consideration",
        note: bare.note ?? null,
        proposedLng: null,
        proposedLat: null,
        proposedName: null,
        createdBy: "local",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        hasProposedPoint: false,
      });
    }
    for (const [signalId, pt] of Object.entries(localCorrections)) {
      const existing = bySignal.get(signalId);
      if (existing?.hasProposedPoint) continue;
      bySignal.set(signalId, {
        id: `local-${signalId}`,
        signalId,
        status: "consideration",
        note: pt.note ?? null,
        proposedLng: pt.lng,
        proposedLat: pt.lat,
        proposedName: pt.name ?? null,
        createdBy: "local",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        hasProposedPoint: true,
      });
    }
    if (locationCorrectionDraft) {
      const { signalId, draftLat, draftLng, phase, note } = locationCorrectionDraft;
      if (phase === "placed" && draftLat != null && draftLng != null) {
        bySignal.set(signalId, {
          id: `draft-${signalId}`,
          signalId,
          status: "consideration",
          note: note ?? null,
          proposedLng: draftLng,
          proposedLat: draftLat,
          proposedName: null,
          createdBy: "draft",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          hasProposedPoint: true,
        });
      } else if (phase === "picking" && !bySignal.has(signalId)) {
        bySignal.set(signalId, {
          id: `draft-${signalId}`,
          signalId,
          status: "consideration",
          note: note ?? null,
          proposedLng: null,
          proposedLat: null,
          proposedName: null,
          createdBy: "draft",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          hasProposedPoint: false,
        });
      }
    }
    return [...bySignal.values()];
  }, [
    locationChallengesQuery.data,
    localBareChallenges,
    localCorrections,
    locationCorrectionDraft,
  ]);

  /* ---- Derive markers: solo deep-link set OR browse feed ---- */
  const allMarkers: CrisisMarker[] = useMemo(() => {
    if (focusEventId) {
      return focusEventQuery.data ? focusEventToMarkers(focusEventQuery.data, locationById) : [];
    }
    if (focusSignalId) {
      return focusSignalQuery.data
        ? applyLocationChallengesToMarkers(
            signalsToMarkers([focusSignalQuery.data], locationById),
            signalChallengesForMap,
          )
        : [];
    }
    if (focusCrisisId) {
      return focusCrisisQuery.data
        ? focusCrisisToMarkers(focusCrisisQuery.data, locationById)
        : [];
    }
    let markers: CrisisMarker[] = [];
    if (dataView === "alert")  markers = alertsToMarkers(alertsQuery.data?.alerts ?? [], locationById);
    if (dataView === "event")  markers = eventsToMarkers(eventsQuery.data?.events ?? [], locationById);
    if (dataView === "signal") {
      markers = applyLocationChallengesToMarkers(
        signalsToMarkers(signalsListQuery.data ?? [], locationById),
        signalChallengesForMap,
      );
    }
    if (dataView === "crisis") markers = crisesToMarkers(crisesQuery.data?.crises ?? [], locationById);
    return markers;
  }, [
    focusEventId,
    focusSignalId,
    focusCrisisId,
    focusEventQuery.data,
    focusSignalQuery.data,
    focusCrisisQuery.data,
    dataView,
    alertsQuery.data,
    eventsQuery.data,
    signalsListQuery.data,
    signalChallengesForMap,
    crisesQuery.data,
    locationById,
  ]);

  const focusMarker = useMemo(() => {
    if (!focusEntityId) return null;
    // Prefer the primary entity pin (event/crisis/signal id), not a child signal.
    return (
      allMarkers.find((m) => m.eventId === focusEntityId) ??
      allMarkers[0] ??
      null
    );
  }, [allMarkers, focusEntityId]);

  const allRegions = useMemo(() => {
    return [];
  }, []);



  /* ---- Filter state ---- */
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);

  const selectedTypeCodes = useMemo((): Set<string> | null => {
    if (selectedTypes.length === 0) return null;
    const codes = new Set<string>();
    for (const value of selectedTypes) {
      const [l1Name, l2Name] = value.split("::");
      const l1 = hierarchy.find((h) => h.name === l1Name);
      const l2 = l1?.groups.find((g) => g.name === l2Name);
      l2?.codes.forEach((c) => codes.add(c.toLowerCase()));
    }
    return codes;
  }, [selectedTypes, hierarchy]);

  // Unscoped / multi-country teams keep a local pick. Do not invent
  // All Countries until scope is ready — that flashed while the team hydrated.
  const [pickedCountry, setPickedCountry] = useState("");
  const [selectedRegion, setSelectedRegion] = useState("All Regions");
  const teamCountryNames = useMemo(() => teamCountries.map((c) => c.name), [teamCountries]);
  // A deep link's place, by id against this page's own locations tree and
  // the active team's scope: only a place the page can show ever overrides.
  const linkScope = useMemo(
    () =>
      resolveLinkScope({
        countryId: mapDeepLink.countryId,
        regionId: mapDeepLink.regionId,
        tree: locationTree,
        teamCountryNames,
        scopeReady,
      }),
    [mapDeepLink.countryId, mapDeepLink.regionId, locationTree, teamCountryNames, scopeReady],
  );
  const linkCountry = linkScope.status === "honoured" ? linkScope.country : undefined;
  const selectedCountry = resolveSelectedCountry(
    teamCountryNames,
    linkCountry ?? workingCountryName ?? pickedCountry,
    scopeReady,
  );
  const lastFocusedCountry = useLastFocusedCountry(selectedCountry);

  /** Whether the region on screen came from the deep link (it goes when the link does). */
  const linkedRegionRef = useRef(false);
  const changeTimeframe = (value: string | null) => {
    setTimeframe((value ?? "30d") as "7d" | "30d" | "90d" | "all");
  };
  const selectedCountryRef = useRef(selectedCountry);
  selectedCountryRef.current = selectedCountry;
  const countryOptionsRef = useRef<string[]>([]);
  const teamCountriesRef = useRef(teamCountries);
  teamCountriesRef.current = teamCountries;
  const getLocationIdRef = useRef(getLocationId);
  getLocationIdRef.current = getLocationId;
  
  const [openPanels, setOpenPanels] = useState<OpenMarkerPanel[]>([]);
  const [keepPanelsOpen, setKeepPanelsOpen] = useState(false);
  const [chromeActiveMarkerId, setChromeActiveMarkerId] = useState<number | null>(null);
  /** Desktop panel boxes for spaghetti connectors (marker id → geometry). */
  const [panelGeometries, setPanelGeometries] = useState<Record<number, PanelGeometry>>({});
  /** Live pin screen positions for open panels (reprojected on map move). */
  const [connectorPins, setConnectorPins] = useState<Record<number, MarkerScreenPoint>>({});
  const mapApiRef = useRef<CrisisMapApi | null>(null);
  const connectorRafRef = useRef<number | null>(null);
  /** When set, camera flies to this marker; closing restores `returnCamera`. */
  const [markerFocus, setMarkerFocus] = useState<{ lng: number; lat: number; zoom: number } | null>(null);
  /** Camera to restore when closing a marker sheet (pre-open pose). */
  const [returnCamera, setReturnCamera] = useState<CameraPose | null>(null);
  /** Bumped on detail close so CrisisMap always flies back to returnCamera. */
  const [forceFlyToken, setForceFlyToken] = useState(0);
  const panelZRef = useRef(10);
  /** Live browse camera from Mapbox (includes cluster fitBounds not tracked by React props). */
  const browseCameraRef = useRef<MapViewCamera | null>(null);
  /** Last browse camera while not in marker focus. */
  const layerCameraRef = useRef<MapViewCamera | null>(null);
  /** Donut-level camera captured when a cluster is tapped (before expand). */
  const donutCameraRef = useRef<MapViewCamera | null>(null);
  /** True after a donut cluster is expanded (until detail closes / panels clear). */
  const openedFromClusterRef = useRef(false);
  /** How many markers were in the last expanded cluster (0 = none). */
  const clusterLeafCountRef = useRef(0);
  /**
   * Camera to restore when the last detail panel closes (pre-open pose for
   * every pin — lonely and group). Decided at open - never mutated inside a
   * setState updater (Strict Mode safe).
   */
  const detailRestoreCameraRef = useRef<CameraPose | null>(null);
  /** True when the open detail should close back to group zoom. */
  const detailCloseIsGroupRef = useRef(false);
  const openPanelsRef = useRef(openPanels);
  openPanelsRef.current = openPanels;
  const returnCameraRef = useRef(returnCamera);
  returnCameraRef.current = returnCamera;
  const markerFocusRef = useRef(markerFocus);
  markerFocusRef.current = markerFocus;

  const handlePlaceSearchSelect = useCallback((hit: MapPlaceSearchSelect) => {
    // Prefer React center/zoom + forceFly so we do not race country restore
    // when clearing markerFocus / cameraSeed in the same turn.
    setMarkerFocus(null);
    markerFocusRef.current = null;
    setCameraSeed(null);
    setFocusDismissed(true);
    const nextPlace: MapPlaceFocusSession = {
      kind: "place",
      id: hit.id,
      label: hit.label,
      center: hit.center,
      zoom: hit.zoom,
    };
    setPlaceFocus(nextPlace);
    writeMapFocusSession(nextPlace);
    setPlaceLookup({
      lng: hit.center[0],
      lat: hit.center[1],
      zoom: hit.zoom,
    });

    // When the hit's parent country is in the user's picker, sync the filter
    // so borders/signals match the search. Out-of-scope countries still fly
    // to the place; leave All Countries (or current pick) alone.
    const matched = matchPickerCountry(countryOptionsRef.current, {
      countryName: hit.countryName,
      countryCode: hit.countryCode,
    });
    if (matched && matched !== selectedCountryRef.current) {
      const location = teamCountriesRef.current.find((c) => c.name === matched);
      if (location) {
        setWorkingCountry(location.id);
      } else {
        setPickedCountry(matched);
        setWorkingCountry(
          getLocationIdRef.current(matched) ?? matched,
          matched,
        );
      }
      setSelectedRegion("All Regions");
    }

    setForceFlyToken((n) => n + 1);
    router.replace("/map", { scroll: false });
    // Bbox places get a tighter fit after the prop fly starts.
    if (hit.bbox) {
      const bbox = hit.bbox;
      window.requestAnimationFrame(() => {
        mapApiRef.current?.flyTo({
          center: hit.center,
          zoom: hit.zoom,
          bbox,
          duration: 700,
        });
      });
    }
    // Drop the short-lived placeLookup boost after the fly. placeFocus keeps
    // owning center/zoom so All Countries does not yank the camera back to
    // global zoom while the place chip is active.
    window.setTimeout(() => setPlaceLookup(null), 850);
  }, [router, setWorkingCountry]);

  const refreshConnectorPins = useCallback(() => {
    const api = mapApiRef.current;
    const panels = openPanelsRef.current;
    if (!api || panels.length === 0) {
      setConnectorPins((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const next: Record<number, MarkerScreenPoint> = {};
    for (const panel of panels) {
      const pt = api.projectMarker(panel.marker.id, panel.marker.lng, panel.marker.lat);
      if (pt) next[panel.marker.id] = pt;
    }
    setConnectorPins(next);
  }, []);

  const handleMapMove = useCallback(() => {
    if (openPanelsRef.current.length === 0) return;
    if (connectorRafRef.current != null) return;
    connectorRafRef.current = window.requestAnimationFrame(() => {
      connectorRafRef.current = null;
      refreshConnectorPins();
    });
  }, [refreshConnectorPins]);

  useEffect(() => {
    refreshConnectorPins();
  }, [openPanels, refreshConnectorPins]);

  useEffect(() => {
    return () => {
      if (connectorRafRef.current != null) {
        window.cancelAnimationFrame(connectorRafRef.current);
      }
    };
  }, []);

  // Drop geometry for panels that closed (unmount also clears via callback).
  useEffect(() => {
    const openIds = new Set(openPanels.map((p) => p.marker.id));
    setPanelGeometries((prev) => {
      let changed = false;
      const next: Record<number, PanelGeometry> = {};
      for (const [idStr, geom] of Object.entries(prev)) {
        const id = Number(idStr);
        if (openIds.has(id)) next[id] = geom;
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [openPanels]);

  const handlePanelGeometryChange = useCallback(
    (markerId: number, geometry: PanelGeometry | null) => {
      setPanelGeometries((prev) => {
        if (geometry == null) {
          if (!(markerId in prev)) return prev;
          const next = { ...prev };
          delete next[markerId];
          return next;
        }
        return { ...prev, [markerId]: geometry };
      });
    },
    [],
  );

  const persistMapView = useCallback((camera?: MapViewCamera) => {
    const live =
      camera ??
      mapApiRef.current?.getViewCamera() ??
      browseCameraRef.current;
    const cameraToSave = live ?? readMapViewState()?.camera ?? null;
    if (!cameraToSave) return;
    writeMapViewState({
      camera: cameraToSave,
      baseMapType: baseMapTypeRef.current,
      openMarkerIds: openPanelsRef.current.map((p) => p.marker.id),
      showSeismic: showSeismicRef.current,
      showRoads: showRoadsRef.current,
      country: selectedCountryRef.current,
    });
  }, []);

  const handleCameraChange = useCallback((camera: MapViewCamera) => {
    // Track browse camera only while not in a marker-detail focus fly.
    // Persist via refs/storage only - do not push camera into React state
    // (mapCenter/mapZoom props → flyTo loop → staggered drag/tilt).
    if (markerFocusRef.current) return;
    browseCameraRef.current = camera;
    layerCameraRef.current = camera;
    if (restoreReady) persistMapView(camera);
    // If the user zooms back out to donut/regional depth, drop group context
    // so the next pin is treated as lonely (close → global).
    const donut = donutCameraRef.current;
    if (
      openedFromClusterRef.current &&
      donut &&
      camera.zoom <= donut.zoom + 0.5
    ) {
      openedFromClusterRef.current = false;
      clusterLeafCountRef.current = 0;
      donutCameraRef.current = null;
    }
  }, [persistMapView, restoreReady]);

  const handleClusterExpand = useCallback((
    camera: MapViewCamera,
    leafCount: number,
  ) => {
    donutCameraRef.current = camera;
    openedFromClusterRef.current = true;
    clusterLeafCountRef.current = leafCount;
  }, []);
  
  const [boundaryLevel, setBoundaryLevel] = useState<BoundaryLevel>(() => {
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.boundaryLevel;
  });
  const [showPopulation, setShowPopulation] = useState(() => {
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.showPopulation;
  });
  const [showRoads, setShowRoads] = useState(() => {
    if (restoredView?.showRoads !== undefined) return restoredView.showRoads;
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.showRoads;
  });
  const showRoadsRef = useRef(showRoads);
  showRoadsRef.current = showRoads;
  const [showNrcLocations, setShowNrcLocations] = useState(() => {
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.showNrcLocations;
  });
  const [showBlockages, setShowBlockages] = useState(() => {
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.showBlockages;
  });
  const [baseMapType, setBaseMapType] = useState<BaseMapType>(() => {
    if (restoredView?.baseMapType) return restoredView.baseMapType;
    const prefs = resolveMapPreferences(getMapPreferences(activeTeamId));
    return prefs.baseMapType;
  });
  const baseMapTypeRef = useRef(baseMapType);
  baseMapTypeRef.current = baseMapType;
  const [showSeismicSignals, setShowSeismicSignals] = useState(
    () => restoredView?.showSeismic === true,
  );
  const showSeismicRef = useRef(showSeismicSignals);
  showSeismicRef.current = showSeismicSignals;

  // Persist basemap / open panels even when the camera is still.
  useEffect(() => {
    if (!restoreReady) return;
    persistMapView();
  }, [baseMapType, openPanels, persistMapView, restoreReady, showSeismicSignals, showRoads]);

  // Persist map preferences to cookie (data view, boundaries, layers)
  useEffect(() => {
    if (!activeTeamId) return;
    setMapPreferencesCookie(activeTeamId, {
      dataView,
      boundaryLevel,
      showPopulation,
      showRoads,
      showNrcLocations,
      showBlockages,
      baseMapType,
    });
  }, [activeTeamId, dataView, boundaryLevel, showPopulation, showRoads, showNrcLocations, showBlockages, baseMapType]);

  // Flush snapshot on leave so View details → Back always has a fresh copy.
  useEffect(() => {
    const flush = () => {
      if (!restoreReady) return;
      persistMapView();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [persistMapView, restoreReady]);
  /** Marker-detail Point altitude samples (Topography only). */
  const [panelAltitudes, setPanelAltitudes] = useState<
    Record<number, PointAltitudeResult>
  >({});

  // Publish basemap so frost chrome (nav + Layers) can remap text contrast
  // on Simple / Topography / Satellite (GH #145). Cleared when leaving /map.
  useEffect(() => {
    document.body.dataset.mapBasemap = baseMapType;
    return () => {
      delete document.body.dataset.mapBasemap;
    };
  }, [baseMapType]);

  useEffect(() => {
    if (!shouldShowPointAltitude(baseMapType) || openPanels.length === 0) {
      setPanelAltitudes({});
      return;
    }
    const sample = () => {
      const api = mapApiRef.current;
      if (!api) return;
      const next: Record<number, PointAltitudeResult> = {};
      for (const panel of openPanelsRef.current) {
        next[panel.marker.id] = api.samplePointAltitude(
          panel.marker.lng,
          panel.marker.lat,
        );
      }
      setPanelAltitudes(next);
    };
    sample();
    // DEM tiles may land after setTerrain - retry briefly for open panels.
    const t1 = window.setTimeout(sample, 400);
    const t2 = window.setTimeout(sample, 1200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [baseMapType, openPanels]);

  /**
   * Blockages UI: always on (BFF default). See `fetch-blockages.ts`.
   * Scoped by map country → LogIE ISO3 (SDN / AFG / VEN); All Countries
   * merges the team’s ISO3 list.
   */
  const blockagesUiEnabled = isBlockagesUiEnabled();
  const [blockagesLoading, setBlockagesLoading] = useState(false);
  const [blockagesHint, setBlockagesHint] = useState<string | undefined>();
  const [blockagesGeoJson, setBlockagesGeoJson] = useState<{
    type: "FeatureCollection";
    features: Array<{
      type: "Feature";
      geometry: unknown;
      properties: Record<string, unknown>;
    }>;
  } | null>(null);

  const blockagesIso3List = useMemo(
    () =>
      blockagesIso3ForMapScope({
        selectedCountry,
        teamCountryNames,
      }),
    [selectedCountry, teamCountryNames],
  );
  const blockagesIso3Key = blockagesIso3List.join(",");

  useEffect(() => {
    if (!blockagesUiEnabled || !showBlockages) {
      setBlockagesGeoJson(null);
      setBlockagesHint(undefined);
      setBlockagesLoading(false);
      return;
    }
    if (blockagesIso3List.length === 0) {
      setBlockagesGeoJson(null);
      setBlockagesHint("No LogIE country in scope");
      setBlockagesLoading(false);
      return;
    }
    let cancelled = false;
    setBlockagesLoading(true);
    setBlockagesHint(undefined);
    fetchBlockagesMapCollection({ iso3: blockagesIso3List })
      .then(({ collection, source, iso3 }) => {
        if (cancelled) return;
        setBlockagesGeoJson(collection);
        setBlockagesHint(blockagesHintFromMeta(collection, source, iso3));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setBlockagesGeoJson(null);
        setBlockagesHint(
          err instanceof Error ? err.message : "Failed to load",
        );
      })
      .finally(() => {
        if (!cancelled) setBlockagesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [blockagesUiEnabled, showBlockages, blockagesIso3Key, blockagesIso3List]);

  /**
   * Seismic activity UI: always on (spike in dev/preview, BFF in prod). See `fetch-usgs-earthquakes.ts`.
   */
  const seismicSignalsUiEnabled = isSeismicSignalsUiEnabled();
  const [seismicSignalsLoading, setSeismicSignalsLoading] = useState(false);
  const [seismicSignalsError, setSeismicSignalsError] = useState<string | undefined>();
  const [seismicSignalsRaw, setSeismicSignalsRaw] =
    useState<SeismicMapCollection | null>(null);
  const [seismicSignalsSource, setSeismicSignalsSource] = useState<
    "spike" | "api" | null
  >(null);

  const seismicFetchWindow = useMemo(() => {
    if (timeframe === "all") {
      const now = new Date();
      return {
        start: new Date(
          now.getTime() - SEISMIC_MAX_WINDOW_DAYS * 24 * 60 * 60 * 1000,
        ).toISOString(),
        end: now.toISOString(),
      };
    }
    return {
      start: timeframeRange.from,
      end: timeframeRange.to,
    };
  }, [timeframe, timeframeRange.from, timeframeRange.to]);

  const seismicSignalsGeoJson = useMemo(
    () =>
      seismicSignalsRaw
        ? filterSeismicMapCollection(seismicSignalsRaw, selectedMonth)
        : null,
    [seismicSignalsRaw, selectedMonth],
  );

  const seismicSignalsHint = seismicSignalsError
    ?? (seismicSignalsGeoJson && seismicSignalsSource
      ? seismicSignalsHintFromMeta(seismicSignalsGeoJson, seismicSignalsSource)
      : undefined);

  useEffect(() => {
    if (!seismicSignalsUiEnabled || !showSeismicSignals) {
      setSeismicSignalsRaw(null);
      setSeismicSignalsSource(null);
      setSeismicSignalsError(undefined);
      setSeismicSignalsLoading(false);
      return;
    }
    let cancelled = false;
    setSeismicSignalsLoading(true);
    setSeismicSignalsError(undefined);
    fetchSeismicSignalsMapCollection({
      bbox: seismicQueryBboxForCountry(selectedCountry),
      start: seismicFetchWindow.start,
      end: seismicFetchWindow.end,
    })
      .then(({ collection, source }) => {
        if (cancelled) return;
        setSeismicSignalsRaw(collection);
        setSeismicSignalsSource(source);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSeismicSignalsRaw(null);
        setSeismicSignalsSource(null);
        setSeismicSignalsError(
          err instanceof Error ? err.message : "Failed to load",
        );
      })
      .finally(() => {
        if (!cancelled) setSeismicSignalsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    seismicSignalsUiEnabled,
    showSeismicSignals,
    selectedCountry,
    seismicFetchWindow.start,
    seismicFetchWindow.end,
  ]);

  // Deep-link from detail Back / Full Map: align Layers data-view chrome only.
  // Markers come from the solo focus queries - do not widen timeframe or wipe
  // browse filters (#108 / show-this-pin).
  useEffect(() => {
    if (!focusEntityId) return;
    if (focusSignalId) setDataView("signal");
    else if (focusCrisisId) setDataView("crisis");
    else if (focusEventId) setDataView("event");
  }, [focusEntityId, focusSignalId, focusCrisisId, focusEventId]);

  // Pulse the deep-linked pin once markers are available.
  useEffect(() => {
    if (!focusMarker) return;
    setChromeActiveMarkerId(focusMarker.id);
  }, [focusMarker]);

  // Resolve the currently-selected country's L0 ID for scoping admin
  // boundary queries and for the country highlight overlay. Null when the
  // user picked All Countries — then we paint every in-scope country's
  // borders (A0/A1/A2) instead of a single-country mask.
  const focusCountryId = useMemo(
    () => (selectedCountry !== ALL_COUNTRIES ? getLocationId(selectedCountry) : null),
    [selectedCountry, getLocationId],
  );
  const isGlobalBrowse = selectedCountry === ALL_COUNTRIES;
  const scopedCountryIds = useMemo(() => teamCountries.map((c) => c.id), [teamCountries]);
  const globalCountryIds = scopedCountryIds.length > 0 ? scopedCountryIds : undefined;
  const boundariesReady = isGlobalBrowse ? scopeReady : !!focusCountryId;
  const scopeCountryIsos = useMemo(
    () =>
      isGlobalBrowse
        ? teamCountries
            .map((c) => isoForCountryName(c.name))
            .filter((iso): iso is string => !!iso)
        : [],
    [isGlobalBrowse, teamCountries],
  );

  const a0Query = api.locations.getAdminBoundaries.useQuery(
    { level: 0, countryIds: globalCountryIds },
    { enabled: boundaryLevel === "A0" && isGlobalBrowse && scopeReady, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const a1Query = api.locations.getAdminBoundaries.useQuery(
    isGlobalBrowse
      ? { level: 1, countryIds: globalCountryIds }
      : { level: 1, countryId: focusCountryId ?? undefined },
    { enabled: boundaryLevel === "A1" && boundariesReady, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const a2Query = api.locations.getAdminBoundaries.useQuery(
    isGlobalBrowse
      ? { level: 2, countryIds: globalCountryIds }
      : { level: 2, countryId: focusCountryId ?? undefined },
    { enabled: boundaryLevel === "A2" && boundariesReady, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const mapboxAdmin1Isos = useMemo(
    () =>
      boundaryLevel === "A1" && isGlobalBrowse && a1Query.isSuccess
        ? scopeIsosMissingPaintableBoundaries(
            teamCountries.map((c) => ({ id: c.id, iso: isoForCountryName(c.name) })),
            a1Query.data ?? [],
          )
        : [],
    [boundaryLevel, isGlobalBrowse, teamCountries, a1Query.isSuccess, a1Query.data],
  );

  const adminBoundaries = useMemo(() => {
    if (boundaryLevel === "A0" && isGlobalBrowse) return a0Query.data ?? [];
    if (boundaryLevel === "A1") return a1Query.data ?? [];
    if (boundaryLevel === "A2") return a2Query.data ?? [];
    return [];
  }, [boundaryLevel, isGlobalBrowse, a0Query.data, a1Query.data, a2Query.data]);

  const adminBoundaryLevel =
    boundaryLevel === "A0" ? 0 : boundaryLevel === "A1" ? 1 : boundaryLevel === "A2" ? 2 : undefined;

  // Population layer: A2 districts with population, lazy-loaded when first enabled.
  // Prefetching on country focus was racing the marker batch and bloating map load.
  const populationQuery = api.locations.getPopulationBoundaries.useQuery(
    { countryId: focusCountryId ?? undefined },
    { enabled: showPopulation && !!focusCountryId, staleTime: Infinity, refetchOnWindowFocus: false },
  );
  const populationBoundaries = useMemo(
    () => (showPopulation ? (populationQuery.data ?? []) : []),
    [showPopulation, populationQuery.data],
  );
  const populationLoading = showPopulation && populationQuery.isFetching && populationBoundaries.length === 0;

  // Country L0 geometry - country highlight paint only. Camera framing uses
  // static countryConfig so switches don't wait on this (often 2–5s) fetch.
  const focusCountryL0Query = api.locations.getById.useQuery(
    { id: focusCountryId! },
    { enabled: !!focusCountryId, staleTime: Infinity, refetchOnWindowFocus: false },
  );
  // Ignore stale prior-country payloads while the new id is in flight.
  const focusCountryGeometry =
    focusCountryL0Query.data?.id === focusCountryId
      ? (focusCountryL0Query.data.geometry ?? undefined)
      : undefined;

  // Region zoom: fetch selected region geometry and fit map to it.
  const selectedRegionId = useMemo(
    () => (selectedRegion !== "All Regions" ? getStateId(selectedCountry, selectedRegion) : null),
    [selectedCountry, selectedRegion, getStateId],
  );
  const regionQuery = api.locations.getById.useQuery(
    { id: selectedRegionId! },
    { enabled: !!selectedRegionId, staleTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
  );
  const fitBoundsGeometry = useMemo(
    () => (selectedRegion !== "All Regions" ? (regionQuery.data?.geometry ?? null) : null),
    [selectedRegion, regionQuery.data],
  );

  /* ---- Derive country/region options from API locations ---- */
  // Do not treat an empty binding list as unscoped while teams are loading —
  // that flashes "All Countries" then snaps to Afghanistan.
  const countryOptions = useMemo(() => {
    if (!scopeReady) {
      return workingCountryName ? [workingCountryName] : [];
    }
    return pickerCountryOptions(apiCountries, teamCountryNames);
  }, [scopeReady, workingCountryName, teamCountryNames, apiCountries]);
  countryOptionsRef.current = countryOptions;
  useReportStaleCountryPick(
    countryOptions,
    linkCountry ?? workingCountryName ?? pickedCountry,
    selectedCountry,
  );

  // Restored camera must belong to the working country. A leftover Sudan
  // pose cannot win over a Venezuela pick (borders/signals vs camera).
  // Place search owns the camera while its chip is active — do not yank
  // to country framing after syncing the filter from a geocode hit.
  useEffect(() => {
    if (!selectedCountry || selectedCountry === "All Countries") return;
    if (placeFocus) return;
    if (cameraSeedForCountry(restoredView, selectedCountry) != null) return;
    setCameraSeed(null);
    setForceFlyToken((n) => n + 1);
  }, [selectedCountry, restoredView, placeFocus]);

  const regionOptions = useMemo(
    () => selectedCountry !== "All Countries" ? getRegions(selectedCountry) : ["All Regions"],
    [selectedCountry, getRegions],
  );

  /* ---- Map center ---- */
  const mapCenter: [number, number] = useMemo(() => {
    if (markerFocus) return [markerFocus.lng, markerFocus.lat];
    // placeFocus (chip) wins over the short-lived placeLookup boost so the
    // camera stays on the search target after placeLookup clears — including
    // when the country filter is still "All Countries".
    if (placeFocus) return placeFocus.center;
    if (placeLookup) return [placeLookup.lng, placeLookup.lat];
    if (returnCamera) return returnCamera.center;
    // Initial restore seed only - live pans stay in Mapbox + sessionStorage.
    // While pendingFocusFly, keep the seed so we restore first, then fly.
    if (cameraSeed) return cameraSeed.center;
    if (focusMarker) return [focusMarker.lng, focusMarker.lat];
    if (selectedCountry !== "All Countries") {
      return getCenter(selectedCountry);
    }
    // Zoom out in place: keep the last country centered instead of jumping
    // to WORLD_VIEW over the Atlantic/Sahel.
    return lastFocusedCountry
      ? getCenter(lastFocusedCountry)
      : WORLD_VIEW.center;
  }, [
    selectedCountry,
    focusMarker,
    markerFocus,
    placeFocus,
    placeLookup,
    returnCamera,
    cameraSeed,
    getCenter,
    lastFocusedCountry,
  ]);

  const mapZoom = useMemo(() => {
    if (markerFocus) return markerFocus.zoom;
    if (placeFocus) return placeFocus.zoom;
    if (placeLookup) return placeLookup.zoom;
    if (returnCamera) return returnCamera.zoom;
    if (cameraSeed) return cameraSeed.zoom;
    if (focusMarker) return MAP_FOCUS_ZOOM;
    if (selectedCountry !== "All Countries") {
      // Same country zoom on mobile and desktop - fitBounds owns framing when
      // geometry/bbox is available; this is the fallback before that lands.
      return getZoom(selectedCountry);
    }
    return WORLD_VIEW.zoom;
  }, [
    selectedCountry,
    focusMarker,
    markerFocus,
    placeFocus,
    placeLookup,
    returnCamera,
    cameraSeed,
    getZoom,
  ]);

  // Full Map: restore persisted camera first, then fly to the focus marker.
  // After that, CrisisMap's userCameraOverride keeps prop echoes from
  // re-flying while the analyst pans/zooms (do not swap center props away —
  // that yanked the camera to world/country and felt staggered).
  useEffect(() => {
    if (!pendingFocusFly || !focusMarker || !focusEntityId) return;
    setCameraSeed(null);
    setPendingFocusFly(false);
    setForceFlyToken((n) => n + 1);
  }, [pendingFocusFly, focusMarker, focusEntityId]);

  // Multi-event crisis: fit all linked event pins once after restore→fly starts.
  const multiEventFitDoneRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusCrisisId) {
      multiEventFitDoneRef.current = null;
      return;
    }
    if (!focusMarker || cameraSeed || pendingFocusFly) return;
    if (multiEventFitDoneRef.current === focusCrisisId) return;
    if (allMarkers.length < 2) {
      multiEventFitDoneRef.current = focusCrisisId;
      return;
    }
    multiEventFitDoneRef.current = focusCrisisId;
    const lngs = allMarkers.map((m) => m.lng);
    const lats = allMarkers.map((m) => m.lat);
    const west = Math.min(...lngs);
    const east = Math.max(...lngs);
    const south = Math.min(...lats);
    const north = Math.max(...lats);
    if (east - west < 1e-5 && north - south < 1e-5) return;
    const id = window.requestAnimationFrame(() => {
      mapApiRef.current?.flyTo({
        center: [focusMarker.lng, focusMarker.lat],
        zoom: MAP_FOCUS_ZOOM,
        bbox: [west, south, east, north],
        duration: 700,
      });
    });
    return () => window.cancelAnimationFrame(id);
  }, [focusCrisisId, focusMarker, cameraSeed, pendingFocusFly, allMarkers]);

  /* ---- Resolve selected location for filtering ---- */
  const selectedLocationId = useMemo(() => {
    if (selectedRegion !== "All Regions") return getStateId(selectedCountry, selectedRegion);
    if (selectedCountry !== "All Countries") return getLocationId(selectedCountry);
    return null;
  }, [selectedCountry, selectedRegion, getLocationId, getStateId]);

  const selectedLocationName = useMemo(() => {
    if (selectedRegion !== "All Regions") return selectedRegion;
    if (selectedCountry !== "All Countries") return selectedCountry;
    return null;
  }, [selectedCountry, selectedRegion]);

  // Reset month when the data view changes - months derived from alerts
  // won't match months derived from signals, so a stale selection would
  // hide everything. Also clear marker panels (Keep panels open is same-view only).
  useEffect(() => {
    setSelectedMonth(null);
    setOpenPanels([]);
    openPanelsRef.current = [];
    setMarkerFocus(null);
    markerFocusRef.current = null;
    setReturnCamera(null);
    detailRestoreCameraRef.current = null;
    detailCloseIsGroupRef.current = false;
    openedFromClusterRef.current = false;
    clusterLeafCountRef.current = 0;
    // Keep deep-link pin pulse when arriving via ?event|signal|crisis= (#108).
    if (!focusEntityId) setChromeActiveMarkerId(null);
  }, [dataView, focusEntityId]);

  const clearOpenPanels = useCallback(() => {
    setOpenPanels([]);
    openPanelsRef.current = [];
    setChromeActiveMarkerId(null);
    setMarkerFocus(null);
    markerFocusRef.current = null;
    setReturnCamera(null);
    donutCameraRef.current = null;
    openedFromClusterRef.current = false;
    clusterLeafCountRef.current = 0;
    detailRestoreCameraRef.current = null;
    detailCloseIsGroupRef.current = false;
  }, []);

  const bumpPanelZ = useCallback(() => {
    panelZRef.current += 1;
    return panelZRef.current;
  }, []);

  const focusOpenPanel = useCallback((markerId: number) => {
    const z = bumpPanelZ();
    setOpenPanels((prev) =>
      prev.map((p) => (p.marker.id === markerId ? { ...p, z } : p)),
    );
  }, [bumpPanelZ]);

  const handlePanelChromeActive = useCallback((markerId: number, active: boolean) => {
    setChromeActiveMarkerId((prev) => {
      if (active) return markerId;
      return prev === markerId ? null : prev;
    });
  }, []);

  const handleStartLocationCorrection = useCallback(
    (marker: CrisisMarker, draft?: { note?: string }) => {
      if (marker.markerKind !== "signal" || !marker.eventId) return;
      setLocationCorrectionDraft({
        signalId: marker.eventId,
        sourceMarkerId: marker.id,
        phase: "picking",
        note: draft?.note,
      });
    },
    [],
  );

  const handleCancelLocationCorrection = useCallback(() => {
    setLocationCorrectionDraft(null);
  }, []);

  const handleRepickLocationCorrection = useCallback(() => {
    setLocationCorrectionDraft((prev) =>
      prev
        ? {
            signalId: prev.signalId,
            sourceMarkerId: prev.sourceMarkerId,
            phase: "picking",
            note: prev.note,
          }
        : null,
    );
  }, []);

  const handleLocationCorrectionMapClick = useCallback(
    (lngLat: { lng: number; lat: number }) => {
      setLocationCorrectionDraft((prev) => {
        if (!prev || prev.phase !== "picking") return prev;
        return {
          ...prev,
          phase: "placed",
          draftLat: lngLat.lat,
          draftLng: lngLat.lng,
        };
      });
    },
    [],
  );

  const handleConfirmLocationCorrection = useCallback(async () => {
    const draft = locationCorrectionDraft;
    if (
      !draft ||
      draft.phase !== "placed" ||
      draft.draftLat == null ||
      draft.draftLng == null
    ) {
      return;
    }
    // Filed for the active team (only its analysts start this flow).
    if (!activeTeamId) return;
    setLocationCorrectionDraft({ ...draft, submitting: true });
    try {
      await submitLocationCorrection.mutateAsync({
        signalId: draft.signalId,
        teamId: activeTeamId,
        note: draft.note,
        proposedLat: draft.draftLat,
        proposedLng: draft.draftLng,
      });
      await Promise.all([
        utils.locationChallenge.listForMap.invalidate(),
        utils.locationChallenge.getBySignal.invalidate({ signalId: draft.signalId }),
      ]);
      setLocalCorrections((prev) => {
        const next = { ...prev };
        delete next[draft.signalId];
        return next;
      });
      setLocationCorrectionDraft(null);
      notifications.show({
        title: tChallenge("modal.successTitle"),
        message: tChallenge("modal.successBody"),
        color: "green",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      const backendMissing = message.includes("LOCATION_CHALLENGE_BACKEND_UNAVAILABLE");
      if (backendMissing) {
        setLocalCorrections((prev) => ({
          ...prev,
          [draft.signalId]: {
            lng: draft.draftLng!,
            lat: draft.draftLat!,
            note: draft.note,
          },
        }));
        setLocationCorrectionDraft(null);
        notifications.show({
          title: tToasts("error"),
          message: tChallenge("errors.backendUnavailable"),
          color: "yellow",
        });
        return;
      }
      setLocationCorrectionDraft({ ...draft, submitting: false });
      const code = (err as { data?: { code?: string } } | null)?.data?.code;
      notifications.show({
        title: tToasts("error"),
        message: tChallenge(challengeErrorKey(code)),
        color: "red",
      });
    }
  }, [
    activeTeamId,
    locationCorrectionDraft,
    submitLocationCorrection,
    utils.locationChallenge.listForMap,
    utils.locationChallenge.getBySignal,
    tChallenge,
    tToasts,
  ]);

  useEffect(() => {
    setLocationCorrectionDraft(null);
  }, [dataView]);

  const closeOpenPanel = useCallback((markerId: number) => {
    const nextPanels = openPanelsRef.current.filter((p) => p.marker.id !== markerId);
    const closingLast =
      nextPanels.length === 0 && openPanelsRef.current.some((p) => p.marker.id === markerId);

    openPanelsRef.current = nextPanels;
    setOpenPanels(nextPanels);
    setChromeActiveMarkerId((prev) => (prev === markerId ? null : prev));
    setLocationCorrectionDraft((prev) =>
      prev?.sourceMarkerId === markerId ? null : prev,
    );

    if (!closingLast) return;

    const restore = lastDetailCloseRestore(detailRestoreCameraRef.current);
    const wasGroup = detailCloseIsGroupRef.current;
    const focused = markerFocusRef.current;
    detailRestoreCameraRef.current = null;
    detailCloseIsGroupRef.current = false;

    // Keep cluster context after a group close so sibling pins still restore
    // group zoom; clear it after a lonely close.
    if (!wasGroup) {
      openedFromClusterRef.current = false;
      clusterLeafCountRef.current = 0;
      donutCameraRef.current = null;
    }

    setMarkerFocus(null);
    markerFocusRef.current = null;

    if (restore) {
      setReturnCamera(restore);
      returnCameraRef.current = restore;
      setForceFlyToken((n) => n + 1);
      return;
    }

    // No snapshot (shouldn't happen on mobile open) — keep framing, don't
    // fitBounds back to country overview.
    if (focused) {
      const target = asCameraPose({
        center: [focused.lng, focused.lat],
        zoom: focused.zoom,
      });
      if (target) {
        setReturnCamera(target);
        returnCameraRef.current = target;
        setForceFlyToken((n) => n + 1);
        return;
      }
    }

    setReturnCamera(null);
    returnCameraRef.current = null;
  }, []);

  /* ---- Filtered markers (location + type, before time) ---- */
  // Split into two passes so the timeline can derive its month chips from
  // what's left after location/type filtering. That way picking Sudan
  // doesn't make the timeline show Afghan-only months and vice versa.
  // Country bbox keeps landmark points that have coordinates but no
  // catalog ancestors (Observe monument geocodes). Region picks stay
  // id-only so a Khartoum pin does not leak into North Darfur.
  const countryBbox = useMemo(() => {
    if (selectedRegion !== "All Regions") return null;
    if (!selectedCountry || selectedCountry === "All Countries" || selectedCountry === ALL_COUNTRIES) {
      return null;
    }
    return staticCountryBounds(selectedCountry);
  }, [selectedCountry, selectedRegion]);

  const markersBeforeTime: CrisisMarker[] = useMemo(() => {
    return allMarkers.filter((m) => {
      if (
        !markerMatchesLocationScope({
          locationId: m.locationId,
          ancestorIds: m.ancestorIds,
          region: m.region,
          lng: m.lng,
          lat: m.lat,
          selectedLocationId,
          selectedLocationName,
          countryBbox,
        })
      ) {
        return false;
      }

      // Disaster type filter via L1/L2 hierarchy picker
      if (selectedTypeCodes !== null && selectedTypeCodes.size > 0) {
        const markerCodes = m.eventTypes ?? [];
        if (!markerCodes.some((c) => selectedTypeCodes.has(c))) return false;
      }

      // Timeframe filtering is now handled server-side in the forMap queries

      return true;
    });
  }, [
    allMarkers,
    selectedLocationId,
    selectedLocationName,
    selectedTypeCodes,
    countryBbox,
  ]);

  // Distinct months present in the current location/type slice, sorted newest
  // first. Markers with no `occurredAt` (e.g. crisis aggregates) are skipped -
  // they show up regardless of which month is picked. When Seismic activity is
  // on, earthquake `time` months are unioned in so a ShakeMap can create a chip
  // even if no alert/event landed that month.
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const m of markersBeforeTime) {
      if (!m.occurredAt) continue;
      const d = new Date(m.occurredAt);
      if (Number.isNaN(d.getTime())) continue;
      // YYYY-MM - UTC so a marker that arrived at 23:30 on Jun 30 doesn't
      // shift into July on east-of-UTC clients.
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      set.add(ym);
    }
    if (showSeismicSignals && seismicSignalsRaw) {
      for (const ym of seismicYearMonths(seismicSignalsRaw)) set.add(ym);
    }
    return [...set].sort().reverse();
  }, [markersBeforeTime, showSeismicSignals, seismicSignalsRaw]);

  // Auto-clear the month selection if it's no longer in the current option
  // set (happens when filtering down to a country/region that has no data
  // for the previously-picked month).
  useEffect(() => {
    if (selectedMonth && !availableMonths.includes(selectedMonth)) {
      setSelectedMonth(null);
    }
  }, [availableMonths, selectedMonth]);

  /* ---- Apply timeline filter on top (skipped in solo focus mode) ---- */
  const currentMarkers: CrisisMarker[] = useMemo(() => {
    if (isFocusMode) return allMarkers;
    if (!selectedMonth) return markersBeforeTime;
    return markersBeforeTime.filter((m) => {
      // Markers without a known timestamp pass through - see availableMonths
      // comment. Time-aware markers must match the picked YYYY-MM.
      if (!m.occurredAt) return true;
      const d = new Date(m.occurredAt);
      if (Number.isNaN(d.getTime())) return true;
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      return ym === selectedMonth;
    });
  }, [isFocusMode, allMarkers, markersBeforeTime, selectedMonth]);

  // Persist map filter scope for event/signal detail prev/next. Mirrors
  // Detection nav-context: without this, detail arrows re-query the unscoped
  // map feed and jump across countries (e.g. Sudan → Venezuela).
  useEffect(() => {
    writeMapNavContext({
      teamId: activeTeamId,
      locationId: selectedLocationId,
      country: selectedCountry,
      region: selectedRegion !== ALL_REGIONS ? selectedRegion : undefined,
      // null = timeframe "all" (must survive JSON round-trip; undefined is dropped)
      from: timeframeRange.from ?? null,
      to: timeframeRange.to ?? null,
    });
  }, [
    activeTeamId,
    selectedLocationId,
    selectedCountry,
    selectedRegion,
    timeframeRange.from,
    timeframeRange.to,
  ]);

  // The same scope, as the CLEAR Agent's Current view (identifiers only).
  useAgentCurrentView({
    filters: mapFiltersForAgent({
      teamId: activeTeamId,
      locationId: selectedLocationId,
      country: selectedCountry,
      region: selectedRegion !== ALL_REGIONS ? selectedRegion : undefined,
      from: timeframeRange.from ?? null,
      to: timeframeRange.to ?? null,
    }),
  });

  // Persist the filtered marker id list the analyst actually sees so detail
  // arrows stay inside that set (country + region + type + timeline).
  useEffect(() => {
    if (isFocusMode) return;
    const ids = currentMarkers
      .map((m) => m.eventId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (dataView === "event") writeMapNavEventIds(ids);
    else if (dataView === "signal") writeMapNavSignalIds(ids);
  }, [isFocusMode, dataView, currentMarkers]);

  // Reopen marker panels from the session snapshot once markers are loaded.
  useEffect(() => {
    if (pendingRestoreMarkerIds.length === 0) {
      if (!restoreReady) setRestoreReady(true);
      return;
    }
    if (currentMarkers.length === 0) return;

    const byId = new Map(currentMarkers.map((m) => [m.id, m]));
    const panels: OpenMarkerPanel[] = [];
    for (const id of pendingRestoreMarkerIds) {
      const marker = byId.get(id);
      if (!marker) continue;
      const proximityOrderIds = orderByProximityTo(
        currentMarkers,
        marker.id,
        (m) => m.id,
      ).map((m) => m.id);
      panels.push({
        marker,
        anchor: null,
        openedAt: Date.now(),
        z: bumpPanelZ(),
        proximityOrderIds,
      });
    }
    if (panels.length > 0) {
      openPanelsRef.current = panels;
      setOpenPanels(panels);
    }
    setPendingRestoreMarkerIds([]);
    setRestoreReady(true);
  }, [currentMarkers, pendingRestoreMarkerIds, restoreReady, bumpPanelZ]);

  /** Resolve a panel's frozen proximity order against the live filtered set. */
  const markersForPanelNav = useCallback(
    (panel: OpenMarkerPanel): CrisisMarker[] => {
      const byId = new Map(currentMarkers.map((m) => [m.id, m]));
      const ordered: CrisisMarker[] = [];
      for (const id of panel.proximityOrderIds) {
        const hit = byId.get(id);
        if (hit) ordered.push(hit);
      }
      // Any new filter members not in the frozen order append by proximity to current.
      if (ordered.length < currentMarkers.length) {
        const seen = new Set(ordered.map((m) => m.id));
        const extras = currentMarkers.filter((m) => !seen.has(m.id));
        if (extras.length > 0 && ordered[0]) {
          ordered.push(
            ...orderByProximityTo(extras, ordered[0].id, (m) => m.id),
          );
        } else {
          ordered.push(...extras);
        }
      }
      return ordered;
    },
    [currentMarkers],
  );

  const stepOpenPanelMarker = useCallback(
    (fromMarkerId: number, direction: "prev" | "next") => {
      const panel =
        openPanelsRef.current.find((p) => p.marker.id === fromMarkerId) ??
        openPanels.find((p) => p.marker.id === fromMarkerId);
      if (!panel) return;
      const ordered = markersForPanelNav(panel);
      const { prev, next } = getAdjacentItem(ordered, fromMarkerId, (m) => m.id);
      const target = direction === "prev" ? prev : next;
      if (!target) return;

      setOpenPanels((panels) => {
        const alreadyOpen = panels.some((p) => p.marker.id === target.id);
        if (alreadyOpen) {
          const z = bumpPanelZ();
          return panels
            .filter((p) => p.marker.id !== fromMarkerId)
            .map((p) => (p.marker.id === target.id ? { ...p, z } : p));
        }
        const z = bumpPanelZ();
        return panels.map((p) =>
          p.marker.id === fromMarkerId
            ? {
                ...p,
                marker: target,
                anchor: null,
                z,
                // Keep the frozen proximity walk - do not re-anchor mid-tour.
                proximityOrderIds: p.proximityOrderIds,
              }
            : p,
        );
      });

      // Mobile: keep detail zoom while the camera follows the stepped pin.
      // Desktop: panel swaps in place - leave the camera alone.
      if (isMobile) {
        const focusZoom = markerFocusRef.current?.zoom ?? MAP_FOCUS_ZOOM;
        const focus = { lng: target.lng, lat: target.lat, zoom: focusZoom };
        setMarkerFocus(focus);
        markerFocusRef.current = focus;
      }
      setChromeActiveMarkerId(target.id);
    },
    [openPanels, markersForPanelNav, bumpPanelZ, isMobile],
  );

  const topOpenPanel = useMemo(() => {
    if (openPanels.length === 0) return null;
    return openPanels.reduce((best, p) => (p.z >= best.z ? p : best));
  }, [openPanels]);

  const connectorLinks = useMemo(() => {
    if (isMobile || openPanels.length === 0) return [];
    const topZ = topOpenPanel?.z ?? 0;
    return openPanels.flatMap((panel) => {
      const pin = connectorPins[panel.marker.id];
      const geom = panelGeometries[panel.marker.id];
      if (!pin || !geom) return [];
      return [{
        id: panel.marker.id,
        pin,
        panel: geom,
        emphasized: panel.z === topZ,
      }];
    });
  }, [isMobile, openPanels, topOpenPanel, connectorPins, panelGeometries]);

  const topPanelAdjacent = useMemo(() => {
    if (!topOpenPanel) {
      return { hasPrev: false, hasNext: false };
    }
    const ordered = markersForPanelNav(topOpenPanel);
    const { prev, next } = getAdjacentItem(
      ordered,
      topOpenPanel.marker.id,
      (m) => m.id,
    );
    return {
      hasPrev: prev != null,
      hasNext: next != null,
    };
  }, [topOpenPanel, markersForPanelNav]);

  const navigateTopPanelPrev = useCallback(() => {
    if (topOpenPanel) stepOpenPanelMarker(topOpenPanel.marker.id, "prev");
  }, [topOpenPanel, stepOpenPanelMarker]);

  const navigateTopPanelNext = useCallback(() => {
    if (topOpenPanel) stepOpenPanelMarker(topOpenPanel.marker.id, "next");
  }, [topOpenPanel, stepOpenPanelMarker]);

  useDetailKeyboardNav({
    enabled: topOpenPanel != null,
    hasPrev: topPanelAdjacent.hasPrev,
    hasNext: topPanelAdjacent.hasNext,
    onPrev: navigateTopPanelPrev,
    onNext: navigateTopPanelNext,
  });

  /* ---- Handlers ---- */
  const handleCountryChange = (value: string | null) => {
    // Picking a country ends a deep link's override.
    if (hasMapDeepLink) {
      const rest = withoutDeepLink(new URLSearchParams(searchParams.toString()), MAP_DEEP_LINK_PARAMS);
      router.replace(`/map${rest}`, { scroll: false });
    }
    const nextCountry = value ?? selectedCountry;
    const location = teamCountries.find((c) => c.name === nextCountry);
    if (location) {
      setWorkingCountry(location.id);
    } else {
      setPickedCountry(nextCountry);
      setWorkingCountry(getLocationId(nextCountry) ?? nextCountry, nextCountry);
    }
    setSelectedRegion("All Regions");
    setCameraSeed(null);
    setPlaceLookup(null);
    setPlaceFocus(null);
    clearMapFocusSession();
    setForceFlyToken((n) => n + 1);
    clearOpenPanels();
  };

  const handleRegionChange = (value: string | null) => {
    linkedRegionRef.current = false;
    setSelectedRegion(value ?? "All Regions");
    setCameraSeed(null);
    setPlaceLookup(null);
    setPlaceFocus(null);
    clearMapFocusSession();
    clearOpenPanels();
  };

  // Region and timeframe as the Map had them in this tab (details and back, a
  // reload, a revisit of a deep link, an Agent navigation's Back), once the
  // country on screen is known, and only for the country they were chosen
  // in. Declared before the deep link, so a fresh Agent move wins.
  const [filtersRestored, setFiltersRestored] = useState(false);
  useEffect(() => {
    if (filtersRestored) return;
    if (!scopeReady || locationTree.length === 0 || linkScope.status === "pending") return;
    setFiltersRestored(true);
    const saved = readMapFiltersSession();
    if (!saved || saved.country !== selectedCountry) return;
    if (saved.region && getRegions(selectedCountry).includes(saved.region)) setSelectedRegion(saved.region);
    setTimeframe(saved.timeframe);
  }, [filtersRestored, scopeReady, locationTree.length, linkScope.status, selectedCountry, getRegions]);
  // Saved on every change (after the restore, so defaults never overwrite them).
  useEffect(() => {
    if (!filtersRestored) return;
    writeMapFiltersSession({ country: selectedCountry, region: selectedRegion, timeframe });
  }, [filtersRestored, selectedCountry, selectedRegion, timeframe]);

  // An Agent deep link: a fresh move applies like picking that country (and
  // region and timeframe) by hand, without touching the working country; a
  // revisit keeps what the restore above brought back. Region and timeframe
  // then leave the URL as ordinary state; the country stays in it as this
  // visit's override.
  useAgentDeepLink({
    path: "/map",
    params: MAP_DEEP_LINK_PARAMS,
    oneShot: MAP_ONE_SHOT_PARAMS,
    scope: linkScope,
    apply: (fresh) => {
      if (!fresh || linkScope.status !== "honoured") return;
      setSelectedRegion(linkScope.region?.name ?? "All Regions");
      linkedRegionRef.current = !!linkScope.region;
      if (mapDeepLink.timeframe) setTimeframe(mapDeepLink.timeframe);
      setCameraSeed(null);
      setPlaceLookup(null);
      setPlaceFocus(null);
      clearMapFocusSession();
      setForceFlyToken((n) => n + 1);
      clearOpenPanels();
    },
    onGone: () => {
      // A region the link set belongs to its country, not the one now shown.
      if (linkedRegionRef.current) setSelectedRegion("All Regions");
      linkedRegionRef.current = false;
    },
  });


  const handleMarkerClick = useCallback(
    (
      marker: MapMarker,
      screenPoint: MarkerScreenPoint,
      camera?: CenterZoom | CameraPose,
    ) => {
      const full =
        currentMarkers.find((m) => m.id === marker.id) ??
        allMarkers.find((m) => m.id === marker.id);
      if (!full) return;

      setPlaceLookup(null);

      // Desktop: open the panel in place - do not fly/reposition the camera.
      // Mobile keeps focus-fly so the pin sits above the bottom sheet.
      if (isMobile) {
        // Click-time camera = group framing after donut expand, or country overview.
        const live = mapApiRef.current?.getViewCamera();
        const prior = asCameraPose(
          camera ?? browseCameraRef.current ?? layerCameraRef.current ?? live,
          live ?? { pitch: 0, bearing: 0 },
        );

        const countryZoom =
          selectedCountry !== "All Countries"
            ? getZoom(selectedCountry)
            : 4;

        // Group (≥2 markers from a donut): keep cluster context for siblings.
        // Every pin — lonely or group — restores this pre-open camera on close.
        const fromGroup =
          openedFromClusterRef.current &&
          clusterLeafCountRef.current >= 2 &&
          prior != null;

        detailCloseIsGroupRef.current = fromGroup;
        const snapshot = keepPreOpenRestore(
          detailRestoreCameraRef.current,
          prior,
        );
        if (snapshot) {
          detailRestoreCameraRef.current = snapshot;
          setReturnCamera(snapshot);
          returnCameraRef.current = snapshot;
        } else {
          detailRestoreCameraRef.current = null;
          setReturnCamera(null);
          returnCameraRef.current = null;
        }

        const focusZoom = mobileMarkerFocusZoom(prior?.zoom, countryZoom);
        setMarkerFocus({ lng: full.lng, lat: full.lat, zoom: focusZoom });
        markerFocusRef.current = { lng: full.lng, lat: full.lat, zoom: focusZoom };
      } else {
        detailCloseIsGroupRef.current = false;
        detailRestoreCameraRef.current = null;
        setReturnCamera(null);
        returnCameraRef.current = null;
        setMarkerFocus(null);
        markerFocusRef.current = null;
      }

      // Re-anchor proximity walk from the clicked pin (nearest cluster first).
      const proximityOrderIds = orderByProximityTo(
        currentMarkers.length > 0 ? currentMarkers : [full],
        full.id,
        (m) => m.id,
      ).map((m) => m.id);

      // Mobile + Keep panels open off: classic single-panel replace.
      const accumulate = keepPanelsOpen && !isMobile;

      setOpenPanels((prev) => {
        const existing = prev.find((p) => p.marker.id === full.id);
        if (existing) {
          // Same pin again: focus only - keep placement so the panel does not jump.
          const z = bumpPanelZ();
          if (!accumulate) {
            return [{ ...existing, z, proximityOrderIds }];
          }
          return prev.map((p) =>
            p.marker.id === full.id ? { ...p, z, proximityOrderIds } : p,
          );
        }

        if (!accumulate) {
          return [{
            marker: full,
            anchor: screenPoint,
            openedAt: Date.now(),
            z: bumpPanelZ(),
            proximityOrderIds,
          }];
        }

        const next: OpenMarkerPanel[] = [
          ...prev,
          {
            marker: full,
            anchor: screenPoint,
            openedAt: Date.now(),
            z: bumpPanelZ(),
            proximityOrderIds,
          },
        ];
        // Soft max 4 - drop oldest by openedAt (FIFO).
        while (next.length > MAX_OPEN_PANELS) {
          let oldestIdx = 0;
          for (let i = 1; i < next.length; i++) {
            if (next[i]!.openedAt < next[oldestIdx]!.openedAt) oldestIdx = i;
          }
          next.splice(oldestIdx, 1);
        }
        return next;
      });
    },
    [allMarkers, currentMarkers, keepPanelsOpen, isMobile, bumpPanelZ, selectedCountry, getZoom],
  );

  const currentMarkersRef = useRef(currentMarkers);
  currentMarkersRef.current = currentMarkers;
  const handleMarkerClickRef = useRef(handleMarkerClick);
  handleMarkerClickRef.current = handleMarkerClick;
  const clearOpenPanelsRef = useRef(clearOpenPanels);
  clearOpenPanelsRef.current = clearOpenPanels;

  // Product Tour step 4: zoom into a dense area and open a marker detail panel.
  // Re-entry (4→3→4) must clear then force-fly: CrisisMap skips flyTo when
  // center/zoom match prev props, and closing with fitBoundsOnFocus can leave
  // those prev props stuck on the first demo focus.
  useEffect(() => {
    let startTimer: number | null = null;

    const runDemoStart = () => {
      const markers = currentMarkersRef.current;
      const pick = pickTourDemoMarker(markers);
      if (!pick) return;

      const nearby = markers.filter(
        (o) => o.id !== pick.id && Math.hypot(o.lng - pick.lng, o.lat - pick.lat) < 0.4,
      ).length;
      const clusterZoom = nearby >= 1 ? 9.2 : 10.5;
      // Anchor on the right half so the detail panel opens to the LEFT of the pin
      // (placeNearMarker: x >= midpoint → panel on left) and does not cover it.
      const screenPoint: MarkerScreenPoint = {
        x: Math.round((typeof window !== "undefined" ? window.innerWidth : 1200) * 0.72),
        y: Math.round((typeof window !== "undefined" ? window.innerHeight : 800) * 0.38),
      };

      handleMarkerClickRef.current(pick, screenPoint, {
        center: [pick.lng, pick.lat],
        zoom: clusterZoom,
      });
      // Desktop marker clicks no longer fly the camera; the tour still needs to.
      if (!isMobile) {
        const focus = { lng: pick.lng, lat: pick.lat, zoom: clusterZoom };
        setMarkerFocus(focus);
        markerFocusRef.current = focus;
      }
      setForceFlyToken((n) => n + 1);
    };

    const onTourDemo = (event: Event) => {
      const detail = (event as CustomEvent<TourMapDemoDetail>).detail;
      if (detail?.action === "stop") {
        if (startTimer != null) {
          window.clearTimeout(startTimer);
          startTimer = null;
        }
        clearOpenPanelsRef.current();
        setForceFlyToken((n) => n + 1);
        return;
      }
      if (detail?.action !== "start") return;

      if (startTimer != null) {
        window.clearTimeout(startTimer);
        startTimer = null;
      }
      // Reset first so markerFocus null commits; then re-open (works every visit).
      clearOpenPanelsRef.current();
      startTimer = window.setTimeout(() => {
        startTimer = null;
        runDemoStart();
      }, 50);
    };

    window.addEventListener(TOUR_MAP_DEMO_EVENT, onTourDemo);
    return () => {
      if (startTimer != null) window.clearTimeout(startTimer);
      window.removeEventListener(TOUR_MAP_DEMO_EVENT, onTourDemo);
    };
  }, [isMobile]);

  const isLoading = isFocusMode
    ? (!!focusEventId && focusEventQuery.isLoading) ||
      (!!focusSignalId && focusSignalQuery.isLoading) ||
      (!!focusCrisisId && focusCrisisQuery.isLoading)
    : (dataView === "alert" && alertsQuery.isLoading) ||
      (dataView === "event" && eventsQuery.isLoading) ||
      (dataView === "signal" && signalsListQuery.isLoading) ||
      (dataView === "crisis" && crisesQuery.isLoading);

  // Show loading overlay only on the initial fetch; timeframe/status
  // refetches keep the previous markers visible via placeholderData.
  const showLoadingOverlay = isLoading;

  // App shell reserves pt/pb gutters for mobile chrome; bleed the map through
  // them so the canvas fills the viewport edge-to-edge under the overlays.
  const mobileTopGutter = 56;
  const mobileBottomGutter = 72;

  return (
    <Box
      mt={{ base: -mobileTopGutter, sm: 0 }}
      mb={{ base: -mobileBottomGutter, sm: 0 }}
      h="100dvh"
      style={{
        position: "relative",
        flex: 1,
        minHeight: 0,
        width: "100%",
        overflow: "hidden",
        background: "var(--color-bg-primary)",
      }}
    >
      {/* Top filters bar - desktop only; mobile uses the Filters icon in MapPanelBar */}
      <Box
        visibleFrom="sm"
        className="absolute top-0 left-0 right-0 z-20"
        data-tour="map-filters"
        data-map-chrome-top
        px={16}
        py={12}
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          pointerEvents: "none",
        }}
      >
        <Group gap={12} style={{ pointerEvents: "auto" }} wrap="wrap">
          {(!hydrated || showCountrySelector || teamCountries.length === 0 || !scopeReady) ? (
            <Select
              size="xs"
              value={selectedCountry || null}
              onChange={handleCountryChange}
              data={countryOptions.map((c) =>
                c === "All Countries" ? { value: c, label: t("filters.allCountries") } : { value: c, label: shortCountryName(c) },
              )}
              style={{ minWidth: 140 }}
              styles={{ input: INPUT_STYLE }}
              label={<FilterLabel>{t("filters.country")}</FilterLabel>}
            />
          ) : (
            <Box>
              <FilterLabel>{t("filters.country")}</FilterLabel>
              <Text fw={600} style={{ fontSize: 13, minWidth: 130, paddingTop: 4 }}>
                {shortCountryName(selectedCountry)}
              </Text>
            </Box>
          )}
          <Select
            size="xs"
            value={selectedRegion}
            onChange={handleRegionChange}
            data={regionOptions.map((r) =>
              r === "All Regions" ? { value: r, label: t("filters.allRegions") } : r,
            )}
            style={{ minWidth: 140 }}
            styles={{ input: INPUT_STYLE }}
            label={<FilterLabel>{t("filters.region")}</FilterLabel>}
          />
          <Box style={{ minWidth: 160 }}>
            <DisasterTypePicker
              label={t("filters.crisisType")}
              hierarchy={hierarchy}
              selected={selectedTypes}
              onChange={setSelectedTypes}
              size="xs"
            />
          </Box>
          <Select
            size="xs"
            value={timeframe}
            onChange={changeTimeframe}
            data={[
              { value: "7d",  label: t("filters.last7days") },
              { value: "30d", label: t("filters.last30days") },
              { value: "90d", label: t("filters.last90days") },
              { value: "all", label: t("filters.allTime") },
            ]}
            style={{ minWidth: 130 }}
            styles={{ input: INPUT_STYLE }}
            label={<FilterLabel>{t("filters.timeframe")}</FilterLabel>}
          />
          {isLoading && <Loader size={14} mt={20} />}
        </Group>
      </Box>

      {/* Map container with loading overlay - above timeline empty space for zoom hit-testing */}
      <Box
        data-tour="map-canvas"
        data-testid="map-browse-camera"
        data-center-lng={mapCenter[0]}
        data-center-lat={mapCenter[1]}
        data-zoom={mapZoom}
        data-country={selectedCountry}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 10,
        }}
      >
        {/* ===== Mapbox Map ===== */}
        <CrisisMap
          markers={currentMarkers}
          regions={allRegions}
          center={mapCenter}
          zoom={mapZoom}
          className="w-full h-full"
          onMarkerClick={handleMarkerClick}
          focusCountryPCode={
            selectedCountry !== "All Countries"
              ? resolveCountryConfig(selectedCountry)?.pCode
              : undefined
          }
          focusCountryName={
            selectedCountry !== "All Countries" ? selectedCountry : undefined
          }
          scopeCountryIsos={scopeCountryIsos}
          mapboxAdmin1Isos={mapboxAdmin1Isos}
          focusCountryGeometry={focusCountryGeometry}
          adminBoundaries={adminBoundaries}
          adminBoundaryLevel={adminBoundaryLevel}
          fitBoundsGeometry={focusEntityId || markerFocus || placeFocus || placeLookup ? null : fitBoundsGeometry}
          fitBoundsOnFocus={
            !focusEntityId && !markerFocus && !placeFocus && !placeLookup && !returnCamera && !cameraSeed
          }
          initialPitch={cameraSeed?.pitch ?? restoredView?.camera.pitch ?? 0}
          initialBearing={cameraSeed?.bearing ?? restoredView?.camera.bearing ?? 0}
          forceFlyToken={forceFlyToken}
          flyDuration={markerFocus || placeFocus || placeLookup || focusEntityId ? 500 : (!cameraSeed && !focusEntityId && selectedCountry !== "All Countries" ? 1200 : 650)}
          // Keep pin above the ~45vh sheet + breathing room.
          flyPaddingBottom={
            markerFocus && isMobile
              ? Math.round((typeof window !== "undefined" ? window.innerHeight : 700) * 0.45) + 72
              : 0
          }
          flyPitch={!markerFocus && !placeFocus && !placeLookup ? returnCamera?.pitch : undefined}
          flyBearing={!markerFocus && !placeFocus && !placeLookup ? returnCamera?.bearing : undefined}
          introFromGlobe={
            !cameraSeed && !placeFocus && !placeLookup && !focusEntityId && selectedCountry !== "All Countries"
          }
          preferStableDomMarkers={isFocusMode}
          onCameraChange={handleCameraChange}
          onMapMove={handleMapMove}
          mapApiRef={mapApiRef}
          onClusterExpand={handleClusterExpand}
          populationBoundaries={populationBoundaries}
          showBoundaries={boundaryLevel !== "none"}
          showRoads={showRoads}
          showNrcLocations={showNrcLocations}
          showBlockages={blockagesUiEnabled && showBlockages}
          blockagesGeoJson={blockagesGeoJson}
          showSeismicSignals={seismicSignalsUiEnabled && showSeismicSignals}
          seismicSignalsGeoJson={seismicSignalsGeoJson}
          baseMapType={baseMapType}
          hoveredMarkerId={chromeActiveMarkerId}
          locationPickActive={locationCorrectionDraft?.phase === "picking"}
          onMapClick={handleLocationCorrectionMapClick}
          onLoadError={handleMapLoadError}
          onLoad={handleMapLoaded}
          key={retryNonce}
        >
          {/* Spaghetti under markers (CrisisMap marker z-index 2); panels stay outside. */}
          {!isMobile && <MapPanelConnectors links={connectorLinks} />}
        </CrisisMap>

        {/* Spinner while data loads; error overlay stays up even after queries settle. */}
        {(mapLoadError || (showLoadingOverlay && dataView !== "none")) && (
          <MapLoadingOverlay
            dataView={dataView === "none" ? "alert" : dataView}
            error={mapLoadError ? { message: mapLoadError.message, onRetry: handleRetryMapLoad } : null}
          />
        )}
      </Box>

      {/* ===== Left Panel Bar (Layers / Legend / mobile Filters) ===== */}
      <MapPanelBar
        dataView={dataView}
        onDataViewChange={setDataView}
        showPopulation={showPopulation}
        onShowPopulationChange={setShowPopulation}
        populationLoading={populationLoading}
        boundaryLevel={boundaryLevel}
        onBoundaryLevelChange={setBoundaryLevel}
        showRoads={showRoads}
        onShowRoadsChange={setShowRoads}
        showNrcLocations={showNrcLocations}
        onShowNrcLocationsChange={setShowNrcLocations}
        showBlockages={blockagesUiEnabled ? showBlockages : undefined}
        onShowBlockagesChange={setShowBlockages}
        blockagesHint={blockagesUiEnabled ? blockagesHint : undefined}
        blockagesLoading={blockagesUiEnabled && blockagesLoading}
        showSeismicSignals={seismicSignalsUiEnabled ? showSeismicSignals : undefined}
        onShowSeismicSignalsChange={setShowSeismicSignals}
        seismicSignalsHint={seismicSignalsUiEnabled ? seismicSignalsHint : undefined}
        seismicSignalsLoading={seismicSignalsUiEnabled && seismicSignalsLoading}
        baseMapType={baseMapType}
        onBaseMapTypeChange={setBaseMapType}
        keepPanelsOpen={keepPanelsOpen}
        onKeepPanelsOpenChange={setKeepPanelsOpen}
        filters={
          <Stack gap={10}>
            {(!hydrated || showCountrySelector || teamCountries.length === 0 || !scopeReady) ? (
              <Select
                size="xs"
                value={selectedCountry || null}
                onChange={handleCountryChange}
                data={countryOptions.map((c) =>
                  c === "All Countries" ? { value: c, label: t("filters.allCountries") } : { value: c, label: shortCountryName(c) },
                )}
                styles={{ input: INPUT_STYLE }}
                label={<FilterLabel>{t("filters.country")}</FilterLabel>}
              />
            ) : (
              <Box>
                <FilterLabel>{t("filters.country")}</FilterLabel>
                <Text fw={600} style={{ fontSize: 13, paddingTop: 4 }}>
                  {shortCountryName(selectedCountry)}
                </Text>
              </Box>
            )}
            <Select
              size="xs"
              value={selectedRegion}
              onChange={handleRegionChange}
              data={regionOptions.map((r) =>
                r === "All Regions" ? { value: r, label: t("filters.allRegions") } : r,
              )}
              styles={{ input: INPUT_STYLE }}
              label={<FilterLabel>{t("filters.region")}</FilterLabel>}
            />
            <DisasterTypePicker
              label={t("filters.crisisType")}
              hierarchy={hierarchy}
              selected={selectedTypes}
              onChange={setSelectedTypes}
              size="xs"
            />
            <Select
              size="xs"
              value={timeframe}
              onChange={changeTimeframe}
              data={[
                { value: "7d",  label: t("filters.last7days") },
                { value: "30d", label: t("filters.last30days") },
                { value: "90d", label: t("filters.last90days") },
                { value: "all", label: t("filters.allTime") },
              ]}
              styles={{ input: INPUT_STYLE }}
              label={<FilterLabel>{t("filters.timeframe")}</FilterLabel>}
            />
            {isLoading && <Loader size={14} />}
          </Stack>
        }
      />

      {/* ===== Marker detail panel(s) ===== */}
      {openPanels.map((panel) => {
        const ordered = markersForPanelNav(panel);
        const { prev, next } = getAdjacentItem(
          ordered,
          panel.marker.id,
          (m) => m.id,
        );
        return (
          <MapMarkerDetail
            key={panel.marker.id}
            marker={panel.marker}
            pointAltitude={
              shouldShowPointAltitude(baseMapType)
                ? (panelAltitudes[panel.marker.id] ?? null)
                : null
            }
            anchor={panel.anchor}
            livePin={connectorPins[panel.marker.id] ?? null}
            stackZIndex={panel.z}
            onActivate={() => focusOpenPanel(panel.marker.id)}
            onChromeActiveChange={(active) =>
              handlePanelChromeActive(panel.marker.id, active)
            }
            onGeometryChange={(geometry) =>
              handlePanelGeometryChange(panel.marker.id, geometry)
            }
            onClose={() => closeOpenPanel(panel.marker.id)}
            onSwipePrev={
              prev ? () => stepOpenPanelMarker(panel.marker.id, "prev") : undefined
            }
            onSwipeNext={
              next ? () => stepOpenPanelMarker(panel.marker.id, "next") : undefined
            }
            locationCorrection={(() => {
              const draft = locationCorrectionDraft;
              if (!draft) return null;
              const matchesPanel =
                draft.sourceMarkerId === panel.marker.id ||
                draft.signalId === panel.marker.eventId;
              if (!matchesPanel) return null;
              return {
                phase: draft.phase,
                draftLat: draft.draftLat,
                draftLng: draft.draftLng,
                submitting: draft.submitting,
              };
            })()}
            onStartLocationCorrection={(draft) =>
              handleStartLocationCorrection(panel.marker, draft)
            }
            onCancelLocationCorrection={handleCancelLocationCorrection}
            onConfirmLocationCorrection={() => {
              void handleConfirmLocationCorrection();
            }}
            onRepickLocationCorrection={handleRepickLocationCorrection}
            onSwitchToSignalLayer={() => setDataView("signal")}
            onUnavailableChallengeQueue={handleUnavailableChallengeQueue}
          />
        );
      })}

      {/* ===== Bottom chrome: place search + timeline chips (desktop) ===== */}
      {!isMobile && (
        <Box
          className="absolute left-0 right-0 z-30"
          data-map-chrome-bottom
          px={16}
          py={10}
          style={{
            bottom: 12,
            pointerEvents: "none",
          }}
        >
          <Group
            gap={8}
            wrap="nowrap"
            align="center"
            style={{
              pointerEvents: "auto",
              width: "fit-content",
              maxWidth: "100%",
              // Keep overflow visible so the search suggestions aren't clipped.
              overflow: "visible",
            }}
          >
            <MapPlaceSearch
              onSelect={handlePlaceSearchSelect}
              onClear={clearPlaceSearch}
              onStackChange={handlePlaceStackChange}
            />

            {/* Place / entity focus chip — not the timeline month strip.
                Stacked search pills replace the single place chip. */}
            {(isFocusMode || (placeFocus && placeStackCount === 0)) && focusFilterLabel && (
              <MapFocusChip
                label={focusFilterLabel}
                detailHref={focusDetail?.href ?? null}
                detailLinkLabel={focusDetail?.linkLabel}
                clearLabel={t("timeline.clearFocus")}
                onClear={clearSoloFocus}
                maxWidth={220}
                flexShrink={0}
              />
            )}

            {/* Month timeline — browse only; place lookup must not open this. */}
            {!isFocusMode && availableMonths.length > 0 && (
              <Group
                gap={8}
                wrap="nowrap"
                align="center"
                style={{
                  overflowX: "auto",
                  paddingBottom: 2,
                  minWidth: 0,
                  maxWidth: "100%",
                }}
              >
                <Text
                  size="xs"
                  c="var(--color-text-muted)"
                  tt="uppercase"
                  style={{ ...LABEL_STYLE, flexShrink: 0, marginInlineEnd: 4 }}
                >
                  {t("timeline.title")}
                </Text>

                {/* "All time" sentinel - clears the month filter */}
                <button
                  type="button"
                  onClick={() => setSelectedMonth(null)}
                  style={{
                    flexShrink: 0,
                    padding: "4px 12px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: "1px solid",
                    borderColor: selectedMonth === null ? "var(--color-accent)" : "var(--color-border-dark)",
                    background: selectedMonth === null ? "var(--color-accent)" : "var(--color-bg-white)",
                    color: selectedMonth === null ? "white" : "var(--color-text-secondary)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("timeline.allTime")}
                </button>

                {/* Months - newest first (already sorted in availableMonths) */}
                {availableMonths.map((ym) => {
                    // ym is "YYYY-MM"; build a Date on the 1st UTC so format.dateTime
                    // gets a stable instant regardless of viewer timezone.
                    const [yStr, mStr] = ym.split("-");
                    const y = Number(yStr);
                    const mo = Number(mStr);
                    const date = new Date(Date.UTC(y, mo - 1, 1));
                    const active = selectedMonth === ym;
                    return (
                      <button
                        key={ym}
                        type="button"
                        onClick={() => setSelectedMonth(ym)}
                        style={{
                          flexShrink: 0,
                          padding: "4px 12px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                          border: "1px solid",
                          borderColor: active ? "var(--color-accent)" : "var(--color-border-dark)",
                          background: active ? "var(--color-accent)" : "var(--color-bg-white)",
                          color: active ? "white" : "var(--color-text-secondary)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {format.dateTime(date, { month: "short", year: "numeric" })}
                      </button>
                    );
                  })}
              </Group>
            )}
          </Group>
        </Box>
      )}

      {/* Mobile: place search + focus chip (timeline hidden for map real estate) */}
      {isMobile && (
        <Box
          data-map-chrome-place-search
          style={{
            position: "absolute",
            left: 16,
            bottom: mobileBottomGutter + 20,
            zIndex: 30,
            pointerEvents: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            alignItems: "flex-start",
            maxWidth: "min(280px, calc(100vw - 96px))",
          }}
        >
          <MapPlaceSearch
            onSelect={handlePlaceSearchSelect}
            onClear={clearPlaceSearch}
            onStackChange={handlePlaceStackChange}
          />
          {(isFocusMode || (placeFocus && placeStackCount === 0)) && focusFilterLabel && (
            <MapFocusChip
              label={focusFilterLabel}
              detailHref={focusDetail?.href ?? null}
              detailLinkLabel={focusDetail?.linkLabel}
              clearLabel={t("timeline.clearFocus")}
              onClear={clearSoloFocus}
              maxWidth="100%"
            />
          )}
        </Box>
      )}

      {/* Pulse animation for critical markers */}
      <style>{`
        @keyframes pulse-dot {
          0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.4); }
          50% { box-shadow: 0 0 0 8px rgba(220, 38, 38, 0); }
        }
      `}</style>

    </Box>
  );
}

export default function MapPage() {
  // The page seeds its state from the browser: the map preference cookie,
  // the session camera and the place focus. The server sees none of them,
  // so render it after hydration only, or React throws #418.
  return (
    <ClientOnly fallback={<MapLoadingPlaceholder />}>
      <Suspense fallback={null}>
        <MapPageContent />
      </Suspense>
    </ClientOnly>
  );
}
