"use client";

import { Divider, Paper, Stack, Text } from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";
import { Popup } from "react-map-gl/mapbox";
import { CONTEXTUAL_LAYERS, classify, type ContextualLayerId, type ContextualPeriod } from "~/lib/contextual-layers";
import type { RouterOutputs } from "~/trpc/react";
import { CONTEXTUAL_STYLE } from "./config";
import type { InspectedUnit } from "./use-inspected-unit";
import { Swatch } from "./swatch";
import classes from "./tooltip.module.css";
import { samePeriod, useFormatPeriod } from "./use-format-period";

type ContextualUnit = RouterOutputs["contextual"]["values"]["units"][number];

const TOOLTIP_OFFSET_PX = 12;
const TOOLTIP_WIDTH_PX = 222;

type Translate = ReturnType<typeof useTranslations<"mapV2">>;
type Format = ReturnType<typeof useFormatter>;
type ExtraRowData = { label: string; value: string };

const PERCENT = { style: "percent", maximumFractionDigits: 0 } as const;

const EXTRA_ROWS: Record<ContextualLayerId, (extras: ContextualUnit["extras"], t: Translate, format: Format) => ExtraRowData[]> = {
  "food-security": (extras, t, format) =>
    typeof extras.populationInPhase === "number"
      ? [{ label: t("layers.food-security.populationInPhase"), value: format.number(extras.populationInPhase) }]
      : [],
  poverty: (extras, t, format) =>
    (["headcountRatio", "inSeverePoverty"] as const).flatMap((key) => {
      const share = extras[key];
      return typeof share === "number" ? [{ label: t(`layers.poverty.${key}`), value: format.number(share / 100, PERCENT) }] : [];
    }),
  presence: (extras, _t, format) =>
    Array.isArray(extras.sectors)
      ? extras.sectors.map((sector) => ({ label: sector.name, value: format.number(sector.orgCount) }))
      : [],
  displacement: () => [],
};

function ExtraRow({ label, value }: ExtraRowData) {
  return (
    <div className={classes.row}>
      <span className={classes.label}>{label}</span>
      <span className={classes.amount}>{value}</span>
    </div>
  );
}

type ContextualTooltipProps = {
  layer: ContextualLayerId;
  inspected: InspectedUnit;
  unit: ContextualUnit | undefined;
  summaryPeriod: ContextualPeriod | null;
};

export function ContextualTooltip({ layer, inspected, unit, summaryPeriod }: ContextualTooltipProps) {
  const t = useTranslations("mapV2");
  const format = useFormatter();
  const formatPeriod = useFormatPeriod(layer);
  const value = unit?.value ?? null;
  const extraRows = unit && value != null ? EXTRA_ROWS[layer](unit.extras, t, format) : [];
  const ownPeriod = value != null && unit?.period && !samePeriod(unit.period, summaryPeriod) ? unit.period : null;

  return (
    <Popup
      longitude={inspected.lngLat[0]}
      latitude={inspected.lngLat[1]}
      offset={TOOLTIP_OFFSET_PX}
      maxWidth="none"
      closeButton={false}
      closeOnClick={false}
      closeOnMove={false}
      focusAfterOpen={false}
      className="map-v2-tooltip"
    >
      <Paper
        w={TOOLTIP_WIDTH_PX}
        p={10}
        radius="sm"
        shadow="sm"
        withBorder
        style={{ background: "var(--color-bg-white)", borderColor: "var(--color-border)" }}
      >
        <Stack gap={4}>
          <Text size="xs" tt="uppercase" c="var(--color-text-secondary)">
            {t(`layers.${layer}.title`)}
          </Text>
          <Text size="xs" fw={700} lineClamp={2} c="var(--color-text-primary)">
            {inspected.name}
          </Text>
          <div className={classes.value}>
            <Swatch layer={layer} cls={`${classify(value, CONTEXTUAL_LAYERS[layer])}`} />
            <Text size="sm" c="var(--color-text-primary)">
              {value == null
                ? t("contextualLegend.noData")
                : t.rich(`layers.${layer}.value`, {
                    value: format.number(value, CONTEXTUAL_STYLE[layer].format),
                    count: value,
                    b: (chunks) => <strong>{chunks}</strong>,
                  })}
            </Text>
          </div>
          {value != null && (extraRows.length > 0 || ownPeriod) && <Divider color="var(--color-border)" />}
          {extraRows.length > 0 && (
            <div className={classes.extras}>
              {extraRows.map((row, i) => (
                <ExtraRow key={`${i}-${row.label}`} label={row.label} value={row.value} />
              ))}
            </div>
          )}
          {ownPeriod && (
            <Text size="xs" c="var(--color-text-secondary)">
              {t("contextualTooltip.period", { period: formatPeriod(ownPeriod) })}
            </Text>
          )}
        </Stack>
      </Paper>
    </Popup>
  );
}
