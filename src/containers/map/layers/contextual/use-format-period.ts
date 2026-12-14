import { useFormatter, useTranslations } from "next-intl";
import { periodKey, type ContextualLayerId, type ContextualPeriod } from "~/lib/contextual-layers";
import { CONTEXTUAL_STYLE } from "./config";

const utcDay = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function useFormatPeriod(layer: ContextualLayerId) {
  const format = useFormatter();
  const t = useTranslations("mapV2.contextualLegend");
  const style = CONTEXTUAL_STYLE[layer].period;
  return (period: ContextualPeriod) => {
    if (period.kind === "round") {
      return t("round", {
        round: period.round,
        date: format.dateTime(utcDay(period.date), { month: "short", year: "numeric", timeZone: "UTC" }),
      });
    }
    const start = utcDay(period.start);
    const end = utcDay(period.end);
    if (style === "asOf") {
      return t("asOf", { date: format.dateTime(end, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) });
    }
    if (style === "survey") {
      return t("survey", { years: format.dateTimeRange(start, end, { year: "numeric", timeZone: "UTC" }) });
    }
    return format.dateTimeRange(start, end, { month: "short", year: "numeric", timeZone: "UTC" });
  };
}

export const samePeriod = (a: ContextualPeriod | null, b: ContextualPeriod | null) =>
  (a && periodKey(a)) === (b && periodKey(b));
