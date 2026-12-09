"use client";

import { Button } from "@mantine/core";
import { useFormatter, useTranslations } from "next-intl";
import { CONTEXTUAL_LAYERS, type ContextualLayerId, type ContextualPeriod } from "~/lib/contextual-layers";
import type { LegendProps } from "../types";
import { CLASS_TOKENS, CONTEXTUAL_STYLE, RAMP_CLASSES } from "./config";
import { useContextualData } from "./use-contextual-data";
import classes from "./legend.module.css";

const utcDay = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function ContextualLegend({ layer }: LegendProps & { layer: ContextualLayerId }) {
  const t = useTranslations("mapV2.contextualLegend");
  const format = useFormatter();
  const { status, place, values, refetch } = useContextualData(layer);
  const { breaks, hasZero, sourceKey } = CONTEXTUAL_LAYERS[layer];
  const tokens = CLASS_TOKENS[layer];
  const number = (value: number) => format.number(value, CONTEXTUAL_STYLE[layer].format);

  if (status === "global") return <p className={classes.message}>{t("selectCountry")}</p>;
  if (status === "no-data" && place.kind !== "global") {
    return <p className={classes.message}>{t("noDataFor", { place: place.name })}</p>;
  }
  if (status === "error") {
    return (
      <div className={classes.error}>
        <p className={classes.message}>{t("loadFailed")}</p>
        <Button size="compact-xs" variant="default" onClick={refetch}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  const formatPeriod = (period: ContextualPeriod) =>
    format.dateTimeRange(utcDay(period.start), utcDay(period.end), { month: "short", year: "numeric", timeZone: "UTC" });

  const labels = [
    t("below", { value: number(breaks[0]) }),
    t("range", { from: number(breaks[0]), to: number(breaks[1]) }),
    t("range", { from: number(breaks[1]), to: number(breaks[2]) }),
    t("range", { from: number(breaks[2]), to: number(breaks[3]) }),
    t("atLeast", { value: number(breaks[3]) }),
  ];

  return (
    <div className={classes.root}>
      {values?.level && values.period && (
        <p className={classes.summary}>
          {t("levelPeriod", {
            level: t(`byLevel.${values.level}`),
            period: values.periodMostAreas
              ? t("mostAreas", { period: formatPeriod(values.period) })
              : formatPeriod(values.period),
          })}
        </p>
      )}
      <ul className={classes.scale}>
        {RAMP_CLASSES.map((cls, i) => (
          <li key={cls} className={classes.step}>
            <span className={classes.swatch} style={{ background: `var(${tokens[cls]})` }} />
            {labels[i]}
          </li>
        ))}
      </ul>
      <ul className={classes.extra}>
        <li className={classes.extraStep}>
          <span className={classes.extraSwatch} style={{ background: `var(${tokens["no-data"]})` }} />
          {t("noData")}
        </li>
        {hasZero && (
          <li className={classes.extraStep}>
            <span className={classes.zeroSwatch} style={{ background: `var(${tokens.zero})` }} />
            {number(0)}
          </li>
        )}
      </ul>
      <p className={classes.source}>{t("source", { source: t(`sources.${sourceKey}`) })}</p>
    </div>
  );
}
