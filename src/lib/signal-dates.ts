import type { DateTimeFormatOptions } from "next-intl";

export type DateAccuracy = "DAY" | "WEEK" | "MONTH" | "YEAR";

const UTC = "UTC";

export function signalDateFormat(accuracy: DateAccuracy | null | undefined): DateTimeFormatOptions {
  switch (accuracy) {
    case "YEAR":
      return { year: "numeric", timeZone: UTC };
    case "MONTH":
      return { month: "long", year: "numeric", timeZone: UTC };
    default:
      return { day: "numeric", month: "short", year: "numeric", timeZone: UTC };
  }
}
