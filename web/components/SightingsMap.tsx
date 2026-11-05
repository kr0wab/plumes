"use client";

import { useMemo } from "react";
import { CircleMarker, MapContainer, Tooltip } from "react-leaflet";
import { useFormatter, useTranslations } from "next-intl";

import "leaflet/dist/leaflet.css";
import { Basemap } from "@/components/Basemap";

/**
 * Loose point shape — Sighting is structurally compatible with this so the
 * existing call site doesn't need to convert. eBird observations can be
 * adapted by mapping `obsDt → recordedAt` and `locName → city`.
 */
export interface MapPoint {
  id?: string | number;
  lat: number | null;
  lon: number | null;
  recordedAt: string; // ISO
  city?: string | null;
  country?: string | null;
}

interface Props {
  /** Owned sightings or any other points on the map. */
  sightings?: MapPoint[];
  /**
   * Optional secondary marker rendered in a different color — used to
   * highlight a single eBird observation alongside the user's sightings.
   */
  highlight?: MapPoint;
  /**
   * Marker colour scheme. "green" (default) for personal sightings,
   * "blue" for eBird observation data.
   */
  color?: "green" | "blue";
}

interface Cluster {
  key: string;
  lat: number;
  lon: number;
  count: number;
  latestAt: string; // ISO
  city: string | null;
  country: string | null;
}

/** ~10 m bucket — rough enough to merge same-spot recordings, fine enough
 * to keep distinct nearby spots distinct. */
function bucketKey(lat: number, lon: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}

/**
 * Tiny Positron map showing every place the user has heard a given
 * species. Sightings within ~10 m of each other are merged into a single
 * marker, with the radius scaled by count — that way repeat catches at the
 * same spot don't stack invisibly. Optionally renders a single highlight
 * point in a contrasting color (used for eBird observations).
 */
const MARKER_COLORS = {
  green: { stroke: "#2f6b3a", fill: "#2f6b3a" },
  blue: { stroke: "#0369a1", fill: "#7dd3fc" },
};

export function SightingsMap({ sightings = [], highlight, color = "green" }: Props) {
  const { stroke, fill } = MARKER_COLORS[color];
  const t = useTranslations("Maps");
  const format = useFormatter();
  const formatDate = (iso: string) =>
    format.dateTime(new Date(iso), { year: "numeric", month: "numeric", day: "numeric" });
  const clusters = useMemo<Cluster[]>(() => {
    const buckets = new Map<string, Cluster>();
    for (const s of sightings) {
      if (s.lat == null || s.lon == null) continue;
      const key = bucketKey(s.lat, s.lon);
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
        if (s.recordedAt > existing.latestAt) {
          existing.latestAt = s.recordedAt;
          if (s.city) existing.city = s.city;
          if (s.country) existing.country = s.country;
        }
      } else {
        buckets.set(key, {
          key,
          lat: s.lat,
          lon: s.lon,
          count: 1,
          latestAt: s.recordedAt,
          city: s.city ?? null,
          country: s.country ?? null,
        });
      }
    }
    return Array.from(buckets.values());
  }, [sightings]);

  const allPoints = useMemo(() => {
    const pts: Array<[number, number]> = clusters.map((c) => [c.lat, c.lon]);
    if (highlight && highlight.lat != null && highlight.lon != null) {
      pts.push([highlight.lat, highlight.lon]);
    }
    return pts;
  }, [clusters, highlight]);

  if (allPoints.length === 0) return null;

  const single = allPoints.length === 1;
  const center: [number, number] = allPoints[0];
  const bounds = allPoints;

  return (
    <MapContainer
      {...(single
        ? { center, zoom: 11 }
        : { bounds, boundsOptions: { padding: [24, 24], maxZoom: 13 } })}
      className="h-64 w-full rounded-2xl overflow-hidden"
      scrollWheelZoom={false}
      attributionControl={false}
    >
      <Basemap />
      {clusters.map((c) => {
        // 6px base, +1.5px per extra sighting up to a 14px cap
        const radius = Math.min(6 + Math.min(c.count - 1, 5) * 1.5, 14);
        const place = [c.city, c.country].filter(Boolean).join(", ");
        const dateLabel = formatDate(c.latestAt);
        const tooltip =
          c.count === 1
            ? [dateLabel, place].filter(Boolean).join(" · ")
            : `${t("sightingsSummary", { count: c.count, date: dateLabel })}${place ? ` · ${place}` : ""}`;
        return (
          <CircleMarker
            key={c.key}
            center={[c.lat, c.lon]}
            radius={radius}
            pathOptions={{
              color: stroke,
              weight: 2,
              fillColor: fill,
              fillOpacity: 0.65,
            }}
          >
            <Tooltip direction="top" offset={[0, -radius]}>
              <span className="text-xs">{tooltip}</span>
            </Tooltip>
          </CircleMarker>
        );
      })}
      {highlight && highlight.lat != null && highlight.lon != null && (
        <CircleMarker
          center={[highlight.lat, highlight.lon]}
          radius={8}
          pathOptions={{
            color: "#b45309",
            weight: 2,
            fillColor: "#f59e0b",
            fillOpacity: 0.85,
          }}
        >
          <Tooltip direction="top" offset={[0, -8]}>
            <span className="text-xs">
              {[
                formatDate(highlight.recordedAt),
                [highlight.city, highlight.country].filter(Boolean).join(", "),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </Tooltip>
        </CircleMarker>
      )}
    </MapContainer>
  );
}
