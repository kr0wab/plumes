"use client";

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
