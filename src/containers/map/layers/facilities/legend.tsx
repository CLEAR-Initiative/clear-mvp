"use client";

import { Button } from "@mantine/core";
import { useTranslations } from "next-intl";
import { CONTEXTUAL_LAYERS, type PointLayerId } from "~/lib/contextual-layers";
import contextualClasses from "../contextual/legend.module.css";
import type { LegendProps } from "../types";
import { retryFacility, useFacilitySource } from "./source-state";
import classes from "./legend.module.css";

export function FacilityLegend({ layer }: LegendProps & { layer: PointLayerId }) {
  const t = useTranslations("mapV2");
  const { error } = useFacilitySource(layer);

  if (error) {
    return (
      <div className={contextualClasses.error}>
        <p className={contextualClasses.message}>{t("contextualLegend.loadFailed")}</p>
        <Button size="compact-xs" variant="default" onClick={() => retryFacility(layer)}>
          {t("contextualLegend.retry")}
        </Button>
      </div>
    );
  }

  return (
    <div className={contextualClasses.root}>
      <p className={classes.item}>
        <span aria-hidden="true" className={classes.dot} style={{ background: `var(${CONTEXTUAL_LAYERS[layer].colorToken})` }} />
        {t(`layers.${layer}.title`)}
      </p>
      <p className={contextualClasses.source}>
        {t("contextualLegend.source", { source: t("contextualLegend.sources.osm") })} · {t("contextualLegend.sudanOnly")}
      </p>
    </div>
  );
}
