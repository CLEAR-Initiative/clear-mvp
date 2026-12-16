import { CONTEXTUAL_LAYERS } from "~/lib/contextual-layers";
import { ContextualLayer } from "./contextual/layer";
import { ContextualLegend } from "./contextual/legend";
import { DetectionsLayer } from "./detections/layer";
import { DetectionsLegend } from "./detections/legend";
import { FacilityLayer } from "./facilities/layer";
import { FacilityLegend } from "./facilities/legend";
import type { LayerDefinition, LayerProps, LegendProps } from "./types";

export const LAYERS = {
  alerts: {
    kind: "detection",
    Component: (props: LayerProps) => <DetectionsLayer kind="alert" {...props} />,
    Legend: (props: LegendProps) => <DetectionsLegend kind="alert" {...props} />,
  },
  events: {
    kind: "detection",
    Component: (props: LayerProps) => <DetectionsLayer kind="event" {...props} />,
    Legend: (props: LegendProps) => <DetectionsLegend kind="event" {...props} />,
  },
  signals: {
    kind: "detection",
    Component: (props: LayerProps) => <DetectionsLayer kind="signal" {...props} />,
    Legend: (props: LegendProps) => <DetectionsLegend kind="signal" {...props} />,
  },
  "food-security": {
    kind: "contextual",
    group: CONTEXTUAL_LAYERS["food-security"].group,
    Component: (props: LayerProps) => <ContextualLayer layer="food-security" {...props} />,
    Legend: (props: LegendProps) => <ContextualLegend layer="food-security" {...props} />,
  },
  poverty: {
    kind: "contextual",
    group: CONTEXTUAL_LAYERS.poverty.group,
    Component: (props: LayerProps) => <ContextualLayer layer="poverty" {...props} />,
    Legend: (props: LegendProps) => <ContextualLegend layer="poverty" {...props} />,
  },
  presence: {
    kind: "contextual",
    group: CONTEXTUAL_LAYERS.presence.group,
    Component: (props: LayerProps) => <ContextualLayer layer="presence" {...props} />,
    Legend: (props: LegendProps) => <ContextualLegend layer="presence" {...props} />,
  },
  displacement: {
    kind: "contextual",
    group: CONTEXTUAL_LAYERS.displacement.group,
    Component: (props: LayerProps) => <ContextualLayer layer="displacement" {...props} />,
    Legend: (props: LegendProps) => <ContextualLegend layer="displacement" {...props} />,
  },
  "health-facilities": {
    kind: "contextual",
    group: CONTEXTUAL_LAYERS["health-facilities"].group,
    Component: (props: LayerProps) => <FacilityLayer layer="health-facilities" {...props} />,
    Legend: (props: LegendProps) => <FacilityLegend layer="health-facilities" {...props} />,
  },
  "education-facilities": {
    kind: "contextual",
    group: CONTEXTUAL_LAYERS["education-facilities"].group,
    Component: (props: LayerProps) => <FacilityLayer layer="education-facilities" {...props} />,
    Legend: (props: LegendProps) => <FacilityLegend layer="education-facilities" {...props} />,
  },
} satisfies Record<string, LayerDefinition>;

export type LayerId = keyof typeof LAYERS;

export function isLayerId(id: string): id is LayerId {
  return Object.hasOwn(LAYERS, id);
}
