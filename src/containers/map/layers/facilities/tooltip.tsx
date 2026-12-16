"use client";

import { Paper, Stack, Text } from "@mantine/core";
import { useLocale, useTranslations } from "next-intl";
import { Popup } from "react-map-gl/mapbox";
import type { PointLayerId } from "~/lib/contextual-layers";
import { TOOLTIP_OFFSET_PX, TOOLTIP_WIDTH_PX } from "../contextual/tooltip";
import { facilityLines } from "./tooltip-text";
import type { InspectedFacility } from "./use-inspected-facility";

export function FacilityTooltip({ layer, inspected }: { layer: PointLayerId; inspected: InspectedFacility }) {
  const t = useTranslations("mapV2");
  const locale = useLocale();
  const { title, subtitle } = facilityLines(inspected.properties, {
    locale,
    layerName: t(`layers.${layer}.feature`),
    amenityLabel: (amenity) => {
      const key = `facilities.amenities.${amenity}` as "facilities.amenities.hospital";
      return t.has(key) ? t(key) : null;
    },
  });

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
          <Text size="xs" fw={700} lineClamp={2} c="var(--color-text-primary)">
            {title}
          </Text>
          {subtitle && (
            <Text size="xs" c="var(--color-text-secondary)">
              {subtitle}
            </Text>
          )}
        </Stack>
      </Paper>
    </Popup>
  );
}
