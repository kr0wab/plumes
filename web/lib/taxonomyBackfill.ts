"use client";

import { fetchSpeciesEnrichment } from "./api";
import { db } from "./db";

export async function backfillTaxonomy(): Promise<void> {
  const species = await db().species.toArray();
  const missing = species.filter((s) => s.order === undefined);
  if (missing.length === 0) return;

  await Promise.all(
    missing.map(async (s) => {
      try {
        const res = await fetch(
          `/api/ebird/taxonomy?scientific=${encodeURIComponent(s.scientificName)}`,
        );
        if (!res.ok) return;
        const { order } = await res.json();
        await db().species.update(s.scientificName, { order: order ?? null });
      } catch {
        // best-effort
      }
    }),
  );
}

let enrichmentChecked = false;

/**
 * Fills in photo and summary for species saved while the lookup failed
 * (offline, timeout). Runs once per page load; species Wikipedia has nothing
 * for are cheap to re-check, since /api/species is CDN-cached.
 */
export async function backfillEnrichment(): Promise<void> {
  if (enrichmentChecked) return;
  enrichmentChecked = true;
  const species = await db().species.toArray();
  const missing = species.filter((s) => s.imageUrl == null && s.summary == null);
  await Promise.all(
    missing.map(async (s) => {
      const e = await fetchSpeciesEnrichment(s.scientificName, s.commonName);
      if (!e.imageUrl && !e.summary) return;
      await db().species.update(s.scientificName, {
        imageUrl: e.imageUrl,
        imageAttribution: e.imageAttribution,
        summary: e.summary,
        sampleCallUrl: e.sampleCallUrl,
      });
    }),
  );
}
