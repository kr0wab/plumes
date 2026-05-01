"use client";

import { db } from "./db";

export interface ReverseGeocode {
  city: string | null;
  country: string | null;
}

const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/** Round to ~1 km cells so nearby catches share a cache entry. */
function geoCacheKey(lat: number, lon: number): string {
  const r = (n: number) => Math.round(n * 100) / 100;
  return `${r(lat).toFixed(2)},${r(lon).toFixed(2)}`;
}

export async function reverseGeocode(
  lat: number | null,
  lon: number | null,
): Promise<ReverseGeocode> {
  if (lat == null || lon == null) return { city: null, country: null };

  const cell = geoCacheKey(lat, lon);
  const cached = await db().geoCache.get(cell);
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < CACHE_MAX_AGE_MS) {
    return { city: cached.city, country: cached.country };
  }

  try {
    const res = await fetch(
      `/api/reverse-geocode?lat=${lat}&lon=${lon}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return { city: null, country: null };
    const data = (await res.json()) as ReverseGeocode;
    await db().geoCache.put({
      cell,
      city: data.city ?? null,
      country: data.country ?? null,
      fetchedAt: new Date().toISOString(),
    });
    return { city: data.city ?? null, country: data.country ?? null };
  } catch {
    return { city: null, country: null };
  }
}
