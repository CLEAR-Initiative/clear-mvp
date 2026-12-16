export type FacilityLines = { title: string; subtitle: string | null };

type FacilityLinesOptions = {
  locale: string;
  layerName: string;
  amenityLabel: (amenity: string) => string | null;
};

const NAME_FIELDS: Record<"ar" | "other", readonly string[]> = {
  ar: ["name_ar", "name"],
  other: ["name_en", "name_latin", "name"],
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function sentenceCase(tag: string): string {
  const words = tag.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function facilityLines(properties: Record<string, unknown>, options: FacilityLinesOptions): FacilityLines {
  const fields = NAME_FIELDS[options.locale === "ar" ? "ar" : "other"];
  const name = fields.map((field) => text(properties[field])).find((value) => value !== null) ?? null;
  const amenity = text(properties.amenity);
  const kind = amenity === null ? null : (options.amenityLabel(amenity) ?? sentenceCase(amenity));

  if (name !== null) return { title: name, subtitle: kind ?? options.layerName };
  return { title: kind ?? options.layerName, subtitle: null };
}
