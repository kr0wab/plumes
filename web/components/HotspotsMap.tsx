"use client";

import { useMemo } from "react";
import { CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";

import "leaflet/dist/leaflet.css";
import type { Hotspot } from "@/app/api/ebird/hotspots/route";

/**
 * Compact Leaflet map showing the top eBird hotspots near the user,
 * ranked by all-time species count. Marker radius scales with rank.
 */
export function HotspotsMap({ hotspots }: { hotspots: Hotspot[] }) {
  const points = useMemo(
    () => hotspots.filter((h) => h.lat != null && h.lng != null),
    [hotspots],
  );

  if (points.length === 0) return null;

  const bounds: [number, number][] = points.map((h) => [h.lat, h.lng]);

  return (
    <MapContainer
      bounds={bounds}
      boundsOptions={{ padding: [24, 24], maxZoom: 12 }}
      className="h-56 w-full rounded-2xl overflow-hidden"
      scrollWheelZoom={false}
      attributionControl={false}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        subdomains={["a", "b", "c", "d"]}
        attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; OpenStreetMap'
        maxZoom={19}
      />
      {points.map((h, i) => {
        // Top hotspot gets radius 12, rest scale down to 5.
        const radius = Math.max(5, 12 - i * 0.25);
        const opacity = Math.max(0.45, 1 - i * 0.02);
        return (
          <CircleMarker
            key={h.locId}
            center={[h.lat, h.lng]}
            radius={radius}
            pathOptions={{
              color: "#7dd3fc",
              weight: 1.5,
              fillColor: "#bae6fd",
              fillOpacity: opacity,
            }}
          >
            <Tooltip direction="top" offset={[0, -radius]}>
              <span className="text-xs font-medium">{h.locName}</span>
              <br />
              <span className="text-xs text-gray-500">{h.numSpeciesAllTime} species</span>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
