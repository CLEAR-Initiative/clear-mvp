import { describe, expect, it } from "vitest";
import { facilityLines } from "./tooltip-text";

const labels: Record<string, string> = { hospital: "Hospital" };
const options = (locale: string) => ({
  locale,
  layerName: "Health facility",
  amenityLabel: (amenity: string) => labels[amenity] ?? null,
});

describe("facilityLines", () => {
  it.each([
    [{ name: "Ribat", amenity: "hospital" }, { title: "Ribat", subtitle: "Hospital" }],
    [{ name: "", amenity: "hospital" }, { title: "Hospital", subtitle: null }],
    [{ name: "Ribat", amenity: "" }, { title: "Ribat", subtitle: "Health facility" }],
    [{}, { title: "Health facility", subtitle: null }],
  ])("%j gives %j", (properties, lines) => {
    expect(facilityLines(properties, options("en"))).toEqual(lines);
  });

  it("writes an unknown amenity in sentence case", () => {
    expect(facilityLines({ amenity: "health_post" }, options("en"))).toEqual({ title: "Health post", subtitle: null });
  });

  it("takes the Arabic name in ar and the English or Latin name in other locales", () => {
    const properties = { name: "مستشفى", name_ar: "مستشفى الرباط", name_en: "", name_latin: "Mustashfa al-Ribat" };
    expect(facilityLines(properties, options("ar")).title).toBe("مستشفى الرباط");
    expect(facilityLines(properties, options("en")).title).toBe("Mustashfa al-Ribat");
    expect(facilityLines({ name: "مستشفى", name_en: "Ribat Hospital" }, options("fr")).title).toBe("Ribat Hospital");
    expect(facilityLines({ name: "مستشفى" }, options("es")).title).toBe("مستشفى");
  });
});
