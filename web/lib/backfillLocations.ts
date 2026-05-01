"use client";

import { db, type Sighting } from "./db";
import { reverseGeocode } from "./reverseGeocode";

export interface BackfillProgress {
  total: number;
  done: number;
  lastResolved: string | null;
}

function needsBackfill(s: Sighting): boolean {
  return (
    s.lat != null &&
    s.lon != null &&
    !s.city &&
    !s.country &&
    s.id != null
  );
}

export async function countBackfillCandidates(): Promise<number> {
  const all = await db().sightings.toArray();
  return all.filter(needsBackfill).length;
}

/**
 * Reverse-geocode every old sighting that has coordinates but no place name.
 *
 * Nominatim's usage policy caps fresh requests at 1/s. The IndexedDB cache
 * absorbs most calls — when several sightings share a ~1 km cell we hit cache
 * after the first one. We only sleep when the call actually went to the
 * network (detected by elapsed time).
 */
export async function backfillLocations(
  onProgress: (p: BackfillProgress) => void,
): Promise<BackfillProgress> {
  const all = await db().sightings.toArray();
  const todo = all.filter(needsBackfill);
  const total = todo.length;
  let done = 0;
  let lastResolved: string | null = null;
  onProgress({ total, done, lastResolved });

  for (const s of todo) {
    const t0 = performance.now();
    const { city, country } = await reverseGeocode(s.lat, s.lon);
    const elapsed = performance.now() - t0;

    if (s.id != null) {
      await db().sightings.update(s.id, { city, country });
    }
    done += 1;
    const place = [city, country].filter(Boolean).join(", ");
    if (place) lastResolved = place;
    onProgress({ total, done, lastResolved });

    if (elapsed > 100) {
      // Hit the network — respect Nominatim's 1 req/s ceiling.
      const remaining = Math.max(0, 1100 - elapsed);
      if (remaining > 0) {
        await new Promise((r) => setTimeout(r, remaining));
      }
    }
  }

  return { total, done, lastResolved };
}
