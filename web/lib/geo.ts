"use client";

import { getMeta, setMeta } from "./db";

export interface HomeLocation {
  lat: number;
  lon: number;
  city: string | null;
  country: string | null;
  countryCode?: string | null;  // ISO 3166-1 alpha-2 (optional for backward compat)
}

/** Convert an ISO 3166-1 alpha-2 country code to a flag emoji. */
export function countryFlag(code: string | null | undefined): string {
  if (!code || code.length !== 2) return "";
  return [...code.toUpperCase()]
    .map((c) => String.fromCodePoint(c.charCodeAt(0) + 0x1F1A5))
    .join("");
}

const HOME_KEY = "homeLocation";

export async function getHomeLocation(): Promise<HomeLocation | null> {
  return (await getMeta<HomeLocation>(HOME_KEY)) ?? null;
}

export async function setHomeLocation(loc: HomeLocation): Promise<void> {
  await setMeta(HOME_KEY, loc);
}

/**
 * Great-circle distance in kilometres between two lat/lon points.
 * Accuracy is sufficient for the 50 km Field Trip threshold.
 */
export function haversineKm(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface Fix {
  lat: number;
  lon: number;
  accuracyM: number;
  takenAt: string;
}

export async function getFix(timeoutMs = 6000): Promise<Fix | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
          takenAt: new Date(pos.timestamp).toISOString(),
        }),
      () => resolve(null),
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: timeoutMs },
    );
  });
}

export type GeoErrorKind = "denied" | "unavailable" | "timeout" | "unsupported";

/** Map a GeolocationPositionError (or a missing API) to a coarse kind. */
export function geoErrorKind(err?: { code?: number } | null): GeoErrorKind {
  if (typeof navigator === "undefined" || !navigator.geolocation) return "unsupported";
  switch (err?.code) {
    case 1: return "denied";      // PERMISSION_DENIED (incl. OS Location Services off)
    case 2: return "unavailable"; // POSITION_UNAVAILABLE
    case 3: return "timeout";     // TIMEOUT
    default: return "unavailable";
  }
}

/**
 * English guidance for each geolocation failure kind. Kept as a fallback —
 * the UI should show the translated text from `Errors.geo.<kind>` instead.
 */
export const GEO_HELP: Record<GeoErrorKind, string> = {
  denied:
    "Location is turned off for your browser. On iPhone: Settings › Privacy & Security › Location Services (on), then Safari › While Using.",
  unavailable: "Couldn’t determine your location. Try again outdoors or with a stronger signal.",
  timeout: "Location took too long to respond. Tap to try again.",
  unsupported: "This browser doesn’t support location.",
};

/** BirdNET expects week 1..48 (4 weeks per month). */
export function week48(date: Date = new Date()): number {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return Math.min(48, (month - 1) * 4 + Math.min(4, Math.ceil(day / 7)));
}

/** Bucket a coordinate into a ~25 km cell (0.25° latitude) for caching. */
export function gridCell(lat: number, lon: number, date: Date = new Date()): string {
  const r = (n: number) => Math.round(n * 4) / 4;
  return `${r(lat).toFixed(2)},${r(lon).toFixed(2)},${week48(date)}`;
}
