"use client";

import { Paper, Stack, Text } from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";
import { Popup } from "react-map-gl/mapbox";
import type { ContextualLayerId, ContextualPeriod } from "~/lib/contextual-layers";
import type { RouterOutputs } from "~/trpc/react";
import { CONTEXTUAL_STYLE } from "./config";
import type { InspectedUnit } from "./use-inspected-unit";
import { samePeriod, useFormatPeriod } from "./use-format-period";

type ContextualUnit = RouterOutputs["contextual"]["values"]["units"][number];

const TOOLTIP_OFFSET_PX = 12;
const TOOLTIP_WIDTH_PX = 222;

type Translate = ReturnType<typeof useTranslations<"mapV2">>;

const EXTRA_LINES: Record<ContextualLayerId, (extras: ContextualUnit["extras"], t: Translate) => string[]> = {
  "food-security": (extras, t) =>
    typeof extras.populationInPhase === "number"
      ? [t("layers.food-security.populationInPhase", { count: extras.populationInPhase })]
      : [],
  poverty: (extras, t) => [
    ...(typeof extras.headcountRatio === "number"
      ? [t("layers.poverty.headcountRatio", { share: extras.headcountRatio / 100 })]
      : []),
    ...(typeof extras.inSeverePoverty === "number"
      ? [t("layers.poverty.inSeverePoverty", { share: extras.inSeverePoverty / 100 })]
      : []),
  ],
  presence: (extras, t) =>
    Array.isArray(extras.sectors)
      ? extras.sectors.map((sector) => t("layers.presence.sector", { name: sector.name, count: sector.orgCount }))
      : [],
};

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
          <Text size="xs" c="var(--color-text-primary)">
            {value == null
              ? t("contextualLegend.noData")
              : t(`layers.${layer}.value`, { value: format.number(value, CONTEXTUAL_STYLE[layer].format), count: value })}
          </Text>
          {unit &&
            value != null &&
            EXTRA_LINES[layer](unit.extras, t).map((line, i) => (
              <Text key={`${i}-${line}`} size="xs" c="var(--color-text-secondary)">
                {line}
              </Text>
            ))}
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
