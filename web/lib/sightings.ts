"use client";

import { db, getMeta, setMeta, type RarityTier, type Sighting, type Species } from "./db";
import { fetchSpeciesEnrichment, fetchSpeciesList } from "./api";
import { gridCell, week48 } from "./geo";
import { reverseGeocode } from "./reverseGeocode";
import { tierFromProbability } from "./rarity";
import {
  buildContext,
  reconcileBadges,
  badgeById,
  unlockSecretBadge,
  type BadgeDef,
} from "./badges";
import { classifyNonBird } from "./nonBirds";
import { recordSightingDay } from "./streaks";

export interface SaveResult {
  scientificName: string;
  commonName: string;
  imageUrl?: string;
  rarityTier: RarityTier;
  isNewSpecies: boolean;
  isNonBird?: boolean;
  newBadges: BadgeDef[];
}

const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Returns the BirdNET location-filtered species list for (lat, lon, week),
 * using the IndexedDB cache when available. Empty list ⇒ list could not be
 * loaded (network error, missing data, etc.).
 */
export async function getCachedSpeciesList(
  lat: number,
  lon: number,
  date: Date = new Date(),
): Promise<Array<{ scientificName: string; commonName: string; probability: number }>> {
  const cell = gridCell(lat, lon, date);
  const cached = await db().speciesListCache.get(cell);
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < CACHE_MAX_AGE_MS) {
    return cached.species;
  }
  const species = await fetchSpeciesList(lat, lon, week48(date));
  if (species.length > 0) {
    await db().speciesListCache.put({
      cell,
      fetchedAt: new Date().toISOString(),
      species,
    });
  }
  return species;
}

async function getProbabilityFor(
  scientificName: string,
  lat: number | null,
  lon: number | null,
  recordedAt: string,
): Promise<number | null> {
  if (lat == null || lon == null) return null;
  const species = await getCachedSpeciesList(lat, lon, new Date(recordedAt));
  // No valid list loaded — can't determine occurrence.
  if (species.length === 0) return null;
  const hit = species.find((s) => s.scientificName === scientificName);
  // Return 0 (not null) when list is valid but species is absent — genuinely out of range.
  return hit?.probability ?? 0;
}

export async function saveSighting(args: {
  scientificName: string;
  commonName: string;
  confidence: number;
  lat: number | null;
  lon: number | null;
  recordedAt: string;
  audioBlob: Blob;
  durationSec: number;
  hasZooSpecies?: boolean;
}): Promise<SaveResult> {
  // Non-bird detection: fetch image for display but skip collection save.
  const secretBadge = classifyNonBird(args.commonName, args.scientificName);
  if (secretBadge) {
    const enrichment = await fetchSpeciesEnrichment(
      args.scientificName,
      args.commonName,
    );
    const isNew = await unlockSecretBadge(secretBadge.id);
    return {
      scientificName: args.scientificName,
      commonName: args.commonName,
      imageUrl: enrichment.imageUrl ?? undefined,
      rarityTier: "unknown",
      isNewSpecies: false,
      isNonBird: true,
      newBadges: isNew ? [secretBadge] : [],
    };
  }

  const { city, country } = await reverseGeocode(args.lat, args.lon);

  const sighting: Sighting = {
    scientificName: args.scientificName,
    commonName: args.commonName,
    confidence: args.confidence,
    lat: args.lat,
    lon: args.lon,
    city,
    country,
    recordedAt: args.recordedAt,
    audioBlob: args.audioBlob,
    durationSec: args.durationSec,
  };
  await db().sightings.add(sighting);

  const existing = await db().species.get(args.scientificName);
  const probability = await getProbabilityFor(
    args.scientificName,
    args.lat,
    args.lon,
    args.recordedAt,
  );
  const rarityTier =
    existing?.rarityTier && existing.rarityTier !== "unknown"
      ? existing.rarityTier
      : tierFromProbability(probability);

  let speciesRow: Species;
  let isNewSpecies = false;
  if (existing) {
    speciesRow = {
      ...existing,
      totalCaught: existing.totalCaught + 1,
      rarityTier,
    };
  } else {
    isNewSpecies = true;
    const [enrichment, taxonomyRes] = await Promise.all([
      fetchSpeciesEnrichment(args.scientificName, args.commonName),
      fetch(`/api/ebird/taxonomy?scientific=${encodeURIComponent(args.scientificName)}`).then(
        (r) => r.ok ? r.json() : { order: null },
      ).catch(() => ({ order: null })),
    ]);
    speciesRow = {
      scientificName: args.scientificName,
      commonName: enrichment.commonName || args.commonName,
      imageUrl: enrichment.imageUrl,
      imageAttribution: enrichment.imageAttribution,
      summary: enrichment.summary,
      sampleCallUrl: enrichment.sampleCallUrl,
      rarityTier,
      firstCaughtAt: args.recordedAt,
      totalCaught: 1,
      order: taxonomyRes.order ?? null,
    };
  }
  await db().species.put(speciesRow);

  // Zoo species: identified confidently but has zero eBird occurrence at this location.
  if (args.lat != null && probability === 0) {
    const current = (await getMeta<number>("zooSpeciesCount")) ?? 0;
    await setMeta("zooSpeciesCount", current + 1);
  }

  const streak = await recordSightingDay(args.recordedAt);
  const ctx = await buildContext(streak);
  const newBadgeIds = await reconcileBadges(ctx);
  const newBadges = newBadgeIds
    .map((id) => badgeById(id))
    .filter((b): b is BadgeDef => Boolean(b));

  return {
    scientificName: speciesRow.scientificName,
    commonName: speciesRow.commonName,
    imageUrl: speciesRow.imageUrl ?? undefined,
    rarityTier,
    isNewSpecies,
    newBadges,
  };
}
