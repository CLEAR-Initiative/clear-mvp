export type StyleLayer = {
  id: string;
  type?: string;
  metadata?: unknown;
  source?: unknown;
  "source-layer"?: string;
};

export function featureComponent(layer: StyleLayer): string | undefined {
  const metadata = layer.metadata as Record<string, unknown> | undefined;
  const value = metadata?.["mapbox:featureComponent"];
  return typeof value === "string" ? value : undefined;
}

export function streetsSourceLayer(layer: StyleLayer): string | undefined {
  if (featureComponent(layer) !== undefined || layer.source !== "composite") return undefined;
  return layer["source-layer"];
}
