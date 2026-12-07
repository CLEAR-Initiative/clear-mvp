"use client";

import { useState, type ElementType, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  Box, Text, Stack, Group, Checkbox, Divider, Select, SegmentedControl, Loader, Collapse, UnstyledButton,
} from "@mantine/core";
import { IconFilter, IconLayersLinked, IconList } from "@tabler/icons-react";
import type { DataView } from "./map-layers-panel";
import { useFeatureEnabled } from "~/components/feature-flags-provider";
import type { BoundaryLevel } from "./map-settings-popover";
import type { BaseMapType } from "~/components/map/crisis-map";
import {
  SUDAN_NRC_OFFICE_COLORS,
  SUDAN_NRC_OFFICE_TYPE_ORDER,
} from "~/lib/data/sudan-nrc-offices";
import { signalIconUrl } from "~/lib/signals/resolve-icon";
import {
  BLOCKAGES_CASING,
  BLOCKAGES_NOT_PASSABLE,
  BLOCKAGES_RESTRICTED,
} from "~/lib/map/blockages-paint";
export type { HierarchyLevel1 } from "~/components/disaster-type-picker";

type PanelId = "layers" | "legend" | "filters";

// labelKey: i18n keys under map.severities.* - resolved via t() at render time.
const SEVERITY_ITEMS = [
  { labelKey: "critical", color: "var(--color-critical)" },
  { labelKey: "high",     color: "var(--color-warning)" },
  { labelKey: "medium",   color: "#FBBF24" },
  { labelKey: "low",      color: "var(--color-success)" },
] as const;

// labelKey: i18n keys under map.boundaries.* - resolved via t() at render time.
const BOUNDARY_OPTIONS = [
  { value: "none", labelKey: "none" },
  { value: "A0",   labelKey: "a0" },
  { value: "A1",   labelKey: "a1" },
  { value: "A2",   labelKey: "a2" },
] as const;

// labelKey: i18n keys under map.panels.* - resolved via t() at render time.
const BASE_MAP_OPTIONS: { labelKey: BaseMapType; value: BaseMapType }[] = [
  { labelKey: "simple",     value: "simple" },
  { labelKey: "topography", value: "topography" },
  { labelKey: "satellite",  value: "satellite" },
];

// labelKey: i18n keys under map.dataViews.* - resolved via t() at render time.
const DATA_VIEW_OPTIONS: { labelKey: DataView; value: DataView }[] = [
  { labelKey: "none",   value: "none" },
  { labelKey: "crisis", value: "crisis" },
  { labelKey: "alert",  value: "alert" },
  { labelKey: "event",  value: "event" },
  { labelKey: "signal", value: "signal" },
];

// Grouped icon categories for the UI kit legend
const ICON_CATEGORIES = [
  {
    name: "Natural Disasters",
    icons: [
      { slug: "flood", label: "Flood" },
      { slug: "drought", label: "Drought" },
      { slug: "earthquake", label: "Earthquake" },
      { slug: "cyclone", label: "Cyclone/Storm" },
      { slug: "wildfire", label: "Wildfire" },
      { slug: "landslide", label: "Landslide" },
      { slug: "weather", label: "Weather" },
    ],
  },
  {
    name: "Conflict & Security",
    icons: [
      { slug: "conflict", label: "Conflict" },
      { slug: "explosive-hazard", label: "Explosive Hazard" },
      { slug: "human-rights", label: "Human Rights" },
      { slug: "gbv-risk", label: "GBV Risk" },
    ],
  },
  {
    name: "Health & WASH",
    icons: [
      { slug: "disease", label: "Disease/Outbreak" },
      { slug: "hospital", label: "Hospital" },
      { slug: "water-wash", label: "Water/WASH" },
    ],
  },
  {
    name: "Displacement & Migration",
    icons: [
      { slug: "refugees", label: "Refugees/IDPs" },
      { slug: "movement", label: "Movement" },
      { slug: "migration", label: "Migration" },
      { slug: "border-crossing", label: "Border Crossing" },
    ],
  },
  {
    name: "Food & Economic",
    icons: [
      { slug: "food-insecurity", label: "Food Insecurity" },
      { slug: "econ-shock", label: "Economic Shock" },
      { slug: "market-access", label: "Market Access" },
    ],
  },
  {
    name: "Infrastructure & Services",
    icons: [
      { slug: "road-closure", label: "Road Closure" },
      { slug: "power-grid", label: "Power Grid" },
      { slug: "telecomms", label: "Telecommunications" },
      { slug: "school-closure", label: "School Closure" },
      { slug: "supply-chain", label: "Supply Chain" },
    ],
  },
  {
    name: "Operations",
    icons: [
      { slug: "aid-delivery", label: "Aid Delivery" },
      { slug: "cash-assist", label: "Cash Assistance" },
      { slug: "shelter", label: "Shelter" },
      { slug: "protection", label: "Protection" },
      { slug: "logistics", label: "Logistics" },
    ],
  },
  {
    name: "Governance",
    icons: [
      { slug: "gov-policy", label: "Gov Policy" },
    ],
  },
] as const;

interface MapPanelBarProps {
  /**
   * EVERY control below follows one rule, with no exceptions: it renders only
   * when BOTH its value and its handler are supplied. Omit the pair and the
   * control is gone rather than present-but-dead — a page that can't service a
   * control (e.g. /detection, whose data view is fixed per tab) leaves it out.
   *
   * These used to default to a shared `noop`, so a page that forgot to wire one
   * got a control that rendered and swallowed every click. Keep new controls
   * on this pattern: optional pair + an `xEnabled` guard around the block,
   * including the block's own SectionLabel and trailing Divider so hiding it
   * leaves no orphan heading or rule.
   */
  dataView?: DataView;
  onDataViewChange?: (v: DataView) => void;
  showPopulation?: boolean;
  onShowPopulationChange?: (v: boolean) => void;
  populationLoading?: boolean;
  boundaryLevel?: BoundaryLevel;
  onBoundaryLevelChange?: (v: BoundaryLevel) => void;
  showRoads?: boolean;
  onShowRoadsChange?: (v: boolean) => void;
  showNrcLocations?: boolean;
  onShowNrcLocationsChange?: (v: boolean) => void;
  /**
   * When set, Blockages is a live toggle (dev smoke / future #277).
   * When omitted, Blockages stays a Coming-soon stub.
   */
  showBlockages?: boolean;
  onShowBlockagesChange?: (v: boolean) => void;
  blockagesHint?: string;
  blockagesLoading?: boolean;
  /**
   * When set, Seismic activity is a live toggle (Expo #465).
   * When omitted, stays a Coming-soon stub.
   */
  showSeismicSignals?: boolean;
  onShowSeismicSignalsChange?: (v: boolean) => void;
  seismicSignalsHint?: string;
  seismicSignalsLoading?: boolean;
  baseMapType?: BaseMapType;
  onBaseMapTypeChange?: (v: BaseMapType) => void;
  /** Desktop: accumulate marker detail panels instead of replacing. */
  keepPanelsOpen?: boolean;
  onKeepPanelsOpenChange?: (v: boolean) => void;
  /**
   * Mobile-only filter controls (country / region / type / timeframe).
   * When provided, a Filters icon appears below Legend on small screens.
   */
  filters?: ReactNode;
  /**
   * Which edge of the map the icon column sits on. Default "left". On
   * "right" (/detection's rail) the panels open towards the map, to the left
   * of the icons. Content is the same either way.
   */
  placement?: "left" | "right";
}

function IconBtn({
  icon: Icon, active, title, onClick, testId, tourId,
}: {
  icon: ElementType; active: boolean; title: string; onClick: () => void; testId?: string; tourId?: string;
}) {
  return (
    <button
      title={title}
      data-testid={testId}
      data-tour={tourId}
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: 30, height: 30,
        border: "1px solid var(--color-border-dark)", borderRadius: 4,
        background: active ? "var(--color-info-light)" : "var(--map-frost-bg-muted)",
        backdropFilter: active ? undefined : "var(--map-frost-blur)",
        WebkitBackdropFilter: active ? undefined : "var(--map-frost-blur)",
        color: active ? "var(--color-info)" : "var(--color-text-secondary)",
        cursor: "pointer", padding: 0,
        boxShadow: "var(--shadow-sm)", flexShrink: 0,
      }}
    >
      <Icon size={15} />
    </button>
  );
}

function PanelHeader({ children }: { children: string }) {
  return (
    <Text
      fw={700} tt="uppercase" c="var(--color-text-muted)"
      style={{ fontSize: 10, letterSpacing: "0.05em", flexShrink: 0 }}
      px={12} pt={10} pb={8}
      className="border-b border-[var(--color-border)]"
    >
      {children}
    </Text>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    // Opacity lives in the muted token; avoid a second dim pass that fights
    // map frost high-contrast remap (GH #145).
    <Text fw={700} tt="uppercase" c="var(--color-text-muted)" style={{ fontSize: 9, letterSpacing: "0.06em" }} mb={6}>
      {children}
    </Text>
  );
}

/** White-cased line chip — matches Blockages map paint (glow lives on the map). */
function BlockageLineSwatch({
  color,
  dashed = false,
}: {
  color: string;
  dashed?: boolean;
}) {
  return (
    <Box
      w={22}
      h={8}
      style={{
        backgroundColor: BLOCKAGES_CASING,
        borderRadius: 2,
        padding: "2px 2px",
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
        boxShadow: "0 0 0 1px rgba(15, 23, 42, 0.12)",
      }}
    >
      <Box
        w="100%"
        h={dashed ? 0 : 3}
        style={
          dashed
            ? { borderTop: `2px dashed ${color}`, opacity: 0.85 }
            : { backgroundColor: color, borderRadius: 1 }
        }
      />
    </Box>
  );
}

/** Shared horizontal metrics so live toggles and stubs share one left edge. */
const LAYER_ROW_CLASS = "-mx-1 px-1";

/** Standard checkbox row for live layer toggles. */
function LayerCheckRow({
  label,
  checked,
  onChange,
  trailing,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  trailing?: ReactNode;
}) {
  return (
    <Group
      gap={8} py={4} wrap="nowrap" align="center"
      className={`cursor-pointer hover:bg-[var(--color-bg-muted)] ${LAYER_ROW_CLASS}`}
      onClick={() => onChange(!checked)}
      style={{ userSelect: "none" }}
    >
      <Checkbox
        size="xs" checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
        styles={{ input: { cursor: "pointer" }, root: { width: 18, flexShrink: 0 } }}
        onClick={(e) => e.stopPropagation()}
      />
      <Text size="xs" c="var(--color-text-secondary)" style={{ fontSize: 12, flex: 1 }}>
        {label}
      </Text>
      {trailing}
    </Group>
  );
}

/** Disabled stub — same single-line geometry as LayerCheckRow (peer, not nested). */
function LayerStubRow({ label, hint }: { label: string; hint: string }) {
  return (
    <Group
      gap={8} py={4} wrap="nowrap" align="center"
      className={LAYER_ROW_CLASS}
      style={{ userSelect: "none", opacity: 0.55 }}
      title={hint}
    >
      <Checkbox
        size="xs" checked={false} disabled readOnly
        styles={{ input: { cursor: "not-allowed" }, root: { width: 18, flexShrink: 0 } }}
      />
      <Text size="xs" c="var(--color-text-secondary)" style={{ fontSize: 12, flex: 1 }}>
        {label}
      </Text>
      <Text size="xs" c="var(--color-text-muted)" style={{ fontSize: 10, flexShrink: 0 }}>
        {hint}
      </Text>
    </Group>
  );
}


export function MapPanelBar({
  dataView, onDataViewChange,
  showPopulation, onShowPopulationChange,
  populationLoading = false,
  boundaryLevel, onBoundaryLevelChange,
  showRoads, onShowRoadsChange,
  showNrcLocations, onShowNrcLocationsChange,
  showBlockages,
  onShowBlockagesChange,
  blockagesHint,
  blockagesLoading = false,
  showSeismicSignals,
  onShowSeismicSignalsChange,
  seismicSignalsHint,
  seismicSignalsLoading = false,
  baseMapType, onBaseMapTypeChange,
  keepPanelsOpen, onKeepPanelsOpenChange,
  filters,
  placement = "left",
}: MapPanelBarProps) {
  // Crises are hidden while they are redesigned (Ticket #1246).
  const crisisEnabled = useFeatureEnabled("crisis");
  // Unlike the controls above, an unwired blockages/seismic toggle falls back to
  // a Coming-soon stub rather than vanishing — the feature is announced, not
  // absent. Both halves still required, so a half-wired toggle can't look live.
  const blockagesEnabled = showBlockages !== undefined && onShowBlockagesChange !== undefined;
  const seismicSignalsEnabled = showSeismicSignals !== undefined && onShowSeismicSignalsChange !== undefined;
  // Same idiom, now applied to every control: value AND handler, or no control.
  const baseMapEnabled = baseMapType !== undefined && onBaseMapTypeChange !== undefined;
  const roadsEnabled = showRoads !== undefined && onShowRoadsChange !== undefined;
  const nrcEnabled = showNrcLocations !== undefined && onShowNrcLocationsChange !== undefined;
  const keepPanelsEnabled = keepPanelsOpen !== undefined && onKeepPanelsOpenChange !== undefined;
  const dataViewEnabled = dataView !== undefined && onDataViewChange !== undefined;
  const populationEnabled = showPopulation !== undefined && onShowPopulationChange !== undefined;
  const boundariesEnabled = boundaryLevel !== undefined && onBoundaryLevelChange !== undefined;
  const t = useTranslations("map");
  const [active, setActive] = useState<PanelId | null>(null);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  // Toggle-only: map pan/zoom/click must not dismiss — analysts keep the card
  // open while navigating. Close by clicking the active icon again (or another).
  const toggle = (id: PanelId) => setActive((prev) => (prev === id ? null : id));

  return (
    // Mobile: clear the status/safe area + floating burger. Desktop: below the filter bar.
    <Box
      data-map-chrome-left={placement === "left" ? true : undefined}
      className={
        placement === "right"
          ? "absolute z-20 top-4 right-4 bottom-4 pointer-events-none"
          : "absolute z-20 top-14 left-4 sm:top-20 bottom-4 pointer-events-none"
      }
    >
      <Group
        gap={4}
        align="flex-start"
        wrap="nowrap"
        h="100%"
        style={placement === "right" ? { flexDirection: "row-reverse" } : undefined}
      >

        {/* Icon column — Filters is mobile-only (third button under Legend) */}
        <Stack gap={4} className="pointer-events-auto">
          <IconBtn icon={IconLayersLinked} active={active === "layers"} title={t("panels.layers")} onClick={() => toggle("layers")} testId="map-layers-toggle" tourId="map-layers" />
          <IconBtn icon={IconList}         active={active === "legend"} title={t("panels.legend")} onClick={() => toggle("legend")} />
          {filters != null && (
            <Box hiddenFrom="sm">
              <IconBtn
                icon={IconFilter}
                active={active === "filters"}
                title={t("panels.filters")}
                onClick={() => toggle("filters")}
                tourId="map-filters"
              />
            </Box>
          )}
        </Stack>

        {/* Panel content — height capped to the MAP container (not the viewport),
            so an embedded map (e.g. /detection's card) scrolls the panel
            internally instead of clipping it. */}
        {active && (
          <Box
            className="flex flex-col max-h-full pointer-events-auto"
            data-tour={active === "layers" ? "map-layers-panel" : undefined}
          style={{
            width: 260,
            maxWidth: "calc(100vw - 72px)",
            // Frost tokens (globals.css): opaque by default, translucent + blurred
            // on the full-bleed map route. Keep the map container free of
            // `isolation: isolate` so Chromium can sample the WebGL canvas.
            background: "var(--map-frost-bg-muted)",
            backdropFilter: "var(--map-frost-blur)",
            WebkitBackdropFilter: "var(--map-frost-blur)",
            border: "1px solid var(--map-frost-border)",
              boxShadow: "var(--shadow-md)",
            }}
          >
            {/* Layers — cartography first, then overlays / data, then interaction */}
            {active === "layers" && (
              <>
                <PanelHeader>{t("panels.layers")}</PanelHeader>
                <Box style={{ overflowY: "auto", flex: 1, minHeight: 0, WebkitOverflowScrolling: "touch" }}>
                <Stack gap={0} px={12} py={10}>
                  {baseMapEnabled && (
                    <>
                      <SectionLabel>{t("panels.baseMap")}</SectionLabel>
                      <SegmentedControl
                        value={baseMapType}
                        onChange={(v) => onBaseMapTypeChange(v as BaseMapType)}
                        data={BASE_MAP_OPTIONS.map((o) => ({ value: o.value, label: t(`panels.${o.labelKey}`) }))}
                        size="xs"
                        fullWidth
                        styles={{ label: { fontSize: 11, padding: "3px 6px" } }}
                        mb={10}
                      />
                    </>
                  )}

                  {roadsEnabled && (
                    <>
                      <SectionLabel>{t("panels.overlays")}</SectionLabel>
                      <LayerCheckRow
                        label={t("panels.roads")}
                        checked={showRoads}
                        onChange={onShowRoadsChange}
                      />
                      <Divider color="var(--color-bg-muted)" my={10} />
                    </>
                  )}

                  {/* "None" on the level select turns boundaries off — no separate Visible toggle */}
                  {boundariesEnabled && (
                    <>
                      <SectionLabel>{t("panels.boundaries")}</SectionLabel>
                      <Select
                        size="xs"
                        value={boundaryLevel}
                        onChange={(v) => onBoundaryLevelChange((v ?? "A1") as BoundaryLevel)}
                        data={BOUNDARY_OPTIONS.map((o) => ({ value: o.value, label: t(`boundaries.${o.labelKey}`) }))}
                        styles={{ input: { fontWeight: 600, fontSize: 12 } }}
                      />
                      <Divider color="var(--color-bg-muted)" my={10} />
                    </>
                  )}

                  {/* "None" data view hides markers — no separate Visible toggle */}
                  {dataViewEnabled && (
                    <>
                      <SectionLabel>{t("panels.markers")}</SectionLabel>
                      <Box style={{ marginInlineStart: -6, paddingInlineEnd: 10 }}>
                        <SegmentedControl
                          value={dataView}
                          onChange={(v) => onDataViewChange(v as DataView)}
                          data={DATA_VIEW_OPTIONS.filter((o) => crisisEnabled || o.value !== "crisis").map((o) => ({ value: o.value, label: t(`dataViews.${o.labelKey}`) }))}
                          size="xs"
                          fullWidth
                          styles={{
                            root: {
                              background: "transparent",
                              padding: 0,
                            },
                            label: { fontSize: 11, padding: "3px 4px" },
                          }}
                          mb={6}
                        />
                      </Box>
                      <Divider color="var(--color-bg-muted)" my={10} />
                    </>
                  )}

                  {populationEnabled && (
                    <>
                      <SectionLabel>{t("panels.population")}</SectionLabel>
                      <LayerCheckRow
                        label={t("panels.population")}
                        checked={showPopulation}
                        onChange={onShowPopulationChange}
                        trailing={populationLoading ? <Loader size={12} /> : undefined}
                      />
                      <LayerStubRow label={t("panels.idpDensity")} hint={t("panels.comingSoon")} />
                      <Divider color="var(--color-bg-muted)" my={10} />
                    </>
                  )}

                  {/* Hazards: Seismic activity live when enabled */}
                  <SectionLabel>{t("panels.hazards")}</SectionLabel>
                  {seismicSignalsEnabled ? (
                    <LayerCheckRow
                      label={t("panels.seismicSignals")}
                      checked={showSeismicSignals}
                      onChange={onShowSeismicSignalsChange}
                      trailing={
                        seismicSignalsLoading ? (
                          <Loader size={12} />
                        ) : seismicSignalsHint ? (
                          <Text size="10px" c="var(--color-text-muted)" style={{ maxWidth: 120 }} truncate>
                            {seismicSignalsHint}
                          </Text>
                        ) : undefined
                      }
                    />
                  ) : (
                    <LayerStubRow label={t("panels.seismicSignals")} hint={t("panels.comingSoon")} />
                  )}

                  <Divider color="var(--color-bg-muted)" my={10} />

                  {/* Operational: Blockages live when enabled; NRC locations always toggleable */}
                  <SectionLabel>{t("panels.operational")}</SectionLabel>
                  {blockagesEnabled ? (
                    <LayerCheckRow
                      label={t("panels.blockages")}
                      checked={showBlockages}
                      onChange={onShowBlockagesChange}
                      trailing={
                        blockagesLoading ? (
                          <Loader size={12} />
                        ) : blockagesHint ? (
                          <Text size="10px" c="var(--color-text-muted)" style={{ maxWidth: 120 }} truncate>
                            {blockagesHint}
                          </Text>
                        ) : undefined
                      }
                    />
                  ) : (
                    <LayerStubRow label={t("panels.blockages")} hint={t("panels.comingSoon")} />
                  )}
                  {nrcEnabled && (
                    <>
                      <LayerCheckRow
                        label={t("panels.nrcLocations")}
                        checked={showNrcLocations}
                        onChange={onShowNrcLocationsChange}
                      />
                      {showNrcLocations && (
                        <Text
                          size="xs"
                          c="var(--color-text-muted)"
                          style={{ fontSize: 10, lineHeight: 1.35, marginTop: 2, marginBottom: 2 }}
                        >
                          {t("nrcOffices.centroidDisclaimer")}
                        </Text>
                      )}
                    </>
                  )}

                  {/* Interaction preference — not cartography (desktop only) */}
                  {keepPanelsEnabled && (
                    <Box visibleFrom="sm">
                      <Divider color="var(--color-bg-muted)" my={10} />
                      <SectionLabel>{t("panels.panelsSection")}</SectionLabel>
                      <LayerCheckRow
                        label={t("panels.keepPanelsOpen")}
                        checked={keepPanelsOpen}
                        onChange={onKeepPanelsOpenChange}
                      />
                    </Box>
                  )}
                </Stack>
                </Box>
              </>
            )}

            {/* Legend */}
            {active === "legend" && (
              <>
                <PanelHeader>{t("panels.legend")}</PanelHeader>
                <Box style={{ overflowY: "auto", flex: 1, minHeight: 0, WebkitOverflowScrolling: "touch" }}>
                <Stack gap={4} px={12} py={8}>
                  <SectionLabel>{t("panels.severity")}</SectionLabel>
                  {SEVERITY_ITEMS.map((item) => (
                    <Group key={item.labelKey} gap={8}>
                      <Box w={10} h={10} style={{ borderRadius: "50%", backgroundColor: item.color, flexShrink: 0 }} />
                      <Text size="xs" style={{ fontSize: 11 }}>{t(`severities.${item.labelKey}`)}</Text>
                    </Group>
                  ))}

                  {showPopulation && (
                    <>
                      <Divider color="var(--color-bg-muted)" my={4} />
                      <SectionLabel>{t("panels.population")}</SectionLabel>
                      <Box
                        style={{
                          height: 10, borderRadius: 3,
                          background: "linear-gradient(to right, #EFF7FF, #BDD7EE, #6AAED6, #2F8ABE, #0C5FA0, #08306B)",
                        }}
                        mb={4}
                      />
                      <Box style={{ position: "relative", height: 14 }}>
                        {[
                          { label: "0",    pct: 0 },
                          { label: "10k",  pct: 20 },
                          { label: "100k", pct: 40 },
                          { label: "300k", pct: 60 },
                          { label: "600k", pct: 80 },
                          { label: "1.2M", pct: 100 },
                        ].map(({ label, pct }) => (
                          <Text
                            key={label}
                            size="xs"
                            c="var(--color-text-muted)"
                            style={{
                              fontSize: 8,
                              position: "absolute",
                              left: `${pct}%`,
                              transform: pct === 0 ? "none" : pct === 100 ? "translateX(-100%)" : "translateX(-50%)",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {label}
                          </Text>
                        ))}
                      </Box>
                    </>
                  )}

                  {showNrcLocations && (
                    <>
                      <Divider color="var(--color-bg-muted)" my={4} />
                      <SectionLabel>{t("panels.nrcLocations")}</SectionLabel>
                      {SUDAN_NRC_OFFICE_TYPE_ORDER.map((key) => (
                        <Group key={key} gap={8} wrap="nowrap">
                          <Box
                            w={14}
                            h={14}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            <Box
                              w={10}
                              h={10}
                              style={{
                                backgroundColor: SUDAN_NRC_OFFICE_COLORS[key],
                                transform: "rotate(45deg)",
                                borderRadius: 1,
                                border: "1px solid var(--color-bg-muted)",
                              }}
                            />
                          </Box>
                          <Text size="xs" style={{ fontSize: 11 }}>
                            {t(`nrcOffices.types.${key}`)}
                          </Text>
                        </Group>
                      ))}
                      <Text
                        size="xs"
                        c="var(--color-text-muted)"
                        mt={6}
                        style={{ fontSize: 10, lineHeight: 1.35 }}
                      >
                        {t("nrcOffices.centroidDisclaimer")}
                      </Text>
                    </>
                  )}

                  {showBlockages !== undefined && showBlockages && (
                    <>
                      <Divider color="var(--color-bg-muted)" my={4} />
                      <Group justify="space-between" align="flex-start" gap={8} wrap="nowrap">
                        <Box style={{ flex: 1, minWidth: 0 }}>
                          <SectionLabel>{t("panels.blockages")}</SectionLabel>
                          <Stack gap={4}>
                            <Group gap={8} wrap="nowrap">
                              <BlockageLineSwatch color={BLOCKAGES_NOT_PASSABLE} />
                              <Text size="xs" style={{ fontSize: 11 }}>{t("panels.blockagesCurrent")}</Text>
                            </Group>
                            <Group gap={8} wrap="nowrap">
                              <Box
                                w={22}
                                h={8}
                                style={{
                                  backgroundColor: BLOCKAGES_CASING,
                                  borderRadius: 2,
                                  padding: "2px 2px",
                                  display: "flex",
                                  alignItems: "center",
                                  flexShrink: 0,
                                  boxShadow: "0 0 0 1px rgba(15, 23, 42, 0.12)",
                                }}
                              >
                                <Box
                                  w="100%"
                                  h={3}
                                  style={{ backgroundColor: BLOCKAGES_NOT_PASSABLE, borderRadius: 1, opacity: 0.78 }}
                                />
                              </Box>
                              <Text size="xs" style={{ fontSize: 11 }}>{t("panels.blockagesStale")}</Text>
                            </Group>
                          </Stack>
                        </Box>
                        <Stack gap={4} style={{ flexShrink: 0, paddingTop: 14 }} title={t("panels.blockagesStatus")}>
                          <Group gap={4} wrap="nowrap" justify="flex-end">
                            <BlockageLineSwatch color={BLOCKAGES_NOT_PASSABLE} />
                            <Text size="xs" c="var(--color-text-muted)" style={{ fontSize: 9 }}>
                              {t("panels.blockagesNotPassable")}
                            </Text>
                          </Group>
                          <Group gap={4} wrap="nowrap" justify="flex-end">
                            <BlockageLineSwatch color={BLOCKAGES_RESTRICTED} />
                            <Text size="xs" c="var(--color-text-muted)" style={{ fontSize: 9 }}>
                              {t("panels.blockagesRestricted")}
                            </Text>
                          </Group>
                        </Stack>
                      </Group>
                      <Text size="xs" c="var(--color-text-muted)" style={{ fontSize: 10, lineHeight: 1.35 }} mt={4}>
                        {t("panels.blockagesStaleNote")}
                      </Text>
                    </>
                  )}

                </Stack>
                </Box>
              </>
            )}

            {/* Legend — Severity colors + Icon guide */}
            {active === "legend" && (
              <>
                <PanelHeader>{t("panels.legend")}</PanelHeader>
                <Box style={{ overflowY: "auto", flex: 1, minHeight: 0, WebkitOverflowScrolling: "touch" }}>
                <Stack gap={10} px={12} py={10}>
                  <SectionLabel>{t("panels.severity")}</SectionLabel>
                  {SEVERITY_ITEMS.map((item) => (
                    <Group key={item.labelKey} gap={8} wrap="nowrap">
                      <Box w={14} h={14} style={{ borderRadius: "50%", backgroundColor: item.color, flexShrink: 0 }} />
                      <Text size="xs" style={{ fontSize: 11 }}>{t(`severities.${item.labelKey}`)}</Text>
                    </Group>
                  ))}

                  <Divider color="var(--color-bg-muted)" my={10} />

                  <SectionLabel>Icon Guide</SectionLabel>
                  <Text size="xs" c="var(--color-text-muted)" style={{ fontSize: 10, lineHeight: 1.4 }} mb={8}>
                    Event markers show type icons on severity-colored pins at zoom 9+
                  </Text>

                  <Stack gap={8}>
                    {ICON_CATEGORIES.map((category) => (
                      <Box key={category.name}>
                        <UnstyledButton
                          onClick={() => setExpandedCategory(expandedCategory === category.name ? null : category.name)}
                          style={{ width: "100%", textAlign: "left" }}
                          mb={4}
                        >
                          <Group gap={6} wrap="nowrap">
                            <Text size="xs" fw={600} c="var(--color-text-muted)" style={{ fontSize: 9 }}>
                              {expandedCategory === category.name ? "▼" : "▶"}
                            </Text>
                            <Text size="xs" fw={600} style={{ fontSize: 11 }}>
                              {category.name}
                            </Text>
                          </Group>
                        </UnstyledButton>

                        <Collapse in={expandedCategory === category.name}>
                          <Stack gap={4} pl={12}>
                            {category.icons.map((icon) => (
                              <Group key={icon.slug} gap={8} wrap="nowrap">
                                <Box
                                  style={{
                                    width: 18,
                                    height: 18,
                                    flexShrink: 0,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    backgroundColor: "var(--color-bg-muted)",
                                    borderRadius: 3,
                                  }}
                                >
                                  <img
                                    src={signalIconUrl(icon.slug)}
                                    alt={icon.label}
                                    style={{ width: 13, height: 13, filter: "brightness(0) invert(1)" }}
                                  />
                                </Box>
                                <Text size="xs" style={{ fontSize: 11 }}>
                                  {icon.label}
                                </Text>
                              </Group>
                            ))}
                          </Stack>
                        </Collapse>
                      </Box>
                    ))}
                  </Stack>
                </Stack>
                </Box>
              </>
            )}

            {/* Filters — mobile only; desktop keeps the top bar */}
            {active === "filters" && filters != null && (
              <>
                <PanelHeader>{t("panels.filters")}</PanelHeader>
                <Box style={{ overflowY: "auto", flex: 1, minHeight: 0, WebkitOverflowScrolling: "touch" }}>
                <Stack gap={10} px={12} py={10}>
                  {filters}
                </Stack>
                </Box>
              </>
            )}

          </Box>
        )}
      </Group>
    </Box>
  );
}
