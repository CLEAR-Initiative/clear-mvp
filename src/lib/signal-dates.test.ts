import { describe, expect, it } from "vitest";
import { signalDateFormat } from "~/lib/signal-dates";

const MIDNIGHT_UTC = new Date("2026-12-01T00:00:00.000Z");

const render = (accuracy: Parameters<typeof signalDateFormat>[0]) =>
  new Intl.DateTimeFormat("en", signalDateFormat(accuracy)).format(MIDNIGHT_UTC);

describe("signalDateFormat", () => {
  it("shows the day for DAY, WEEK and an unknown accuracy", () => {
    expect(render("DAY")).toBe("Dec 1, 2026");
    expect(render("WEEK")).toBe("Dec 1, 2026");
    expect(render(null)).toBe("Dec 1, 2026");
  });

  it("shows only the month for MONTH and only the year for YEAR", () => {
    expect(render("MONTH")).toBe("December 2026");
    expect(render("YEAR")).toBe("2026");
  });

  it("formats in UTC so a day-granular date never moves to the day before", () => {
    for (const accuracy of ["DAY", "WEEK", "MONTH", "YEAR", null] as const) {
      expect(signalDateFormat(accuracy).timeZone).toBe("UTC");
    }
  });
});
