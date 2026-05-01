"use client";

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
