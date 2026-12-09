import { useFormatter } from "next-intl";
import type { ContextualPeriod } from "~/lib/contextual-layers";

const utcDay = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function useFormatPeriod() {
  const format = useFormatter();
  return (period: ContextualPeriod) =>
    format.dateTimeRange(utcDay(period.start), utcDay(period.end), { month: "short", year: "numeric", timeZone: "UTC" });
}

export const samePeriod = (a: ContextualPeriod | null, b: ContextualPeriod | null) =>
  a?.start === b?.start && a?.end === b?.end;
