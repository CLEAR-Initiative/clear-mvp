"use client";

import { useTranslations } from "next-intl";
import { Marker, useMap } from "react-map-gl/mapbox";
import { ZOOM_RANGE } from "../../constants";
import type { DetectionLayerId } from "../detection-layers";
import { abbreviateCount, clusterSize, type ClusterMarker } from "./clusters";
import { donutBand, donutGradient } from "./donut";

type DetectionClusterMarkerProps = {
  layerId: DetectionLayerId;
  cluster: ClusterMarker;
  opacity: number;
  selected: boolean;
  onSelectStack: (cluster: ClusterMarker) => void;
};

export function DetectionClusterMarker({
  layerId,
  cluster,
  opacity,
  selected,
  onSelectStack,
}: DetectionClusterMarkerProps) {
  const t = useTranslations(`mapV2.layers.${layerId}.cluster`);
  const { current: map } = useMap();
  const { outer, inner } = clusterSize(cluster.count);
  const [longitude, latitude] = cluster.coordinates;

  const onClick = () => {
    if (cluster.stacked) {
      onSelectStack(cluster);
      return;
    }
    map?.flyTo({ center: cluster.coordinates, zoom: Math.min(cluster.expansionZoom, ZOOM_RANGE.max) });
  };

  return (
    <Marker longitude={longitude} latitude={latitude}>
      <button
        type="button"
        className="map-v2-cluster"
        aria-label={t(cluster.stacked ? "stacked" : "zoom", { count: cluster.count })}
        aria-pressed={cluster.stacked ? selected : undefined}
        data-selected={selected || undefined}
        onClick={onClick}
        style={{ width: outer, height: outer, opacity }}
      >
        <span
          className="map-v2-cluster-ring"
          style={{ background: donutGradient(cluster.severity), "--ring-band": `${donutBand(outer)}px` } as React.CSSProperties}
        />
        <span className="map-v2-cluster-count" style={{ width: inner, height: inner }}>
          {abbreviateCount(cluster.count)}
        </span>
      </button>
    </Marker>
  );
}
