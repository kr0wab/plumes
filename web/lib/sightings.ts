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
  unlockBadge,
  unlockSecretBadge,
  appendBadgeUnlockLog,
  type BadgeDef,
} from "./badges";
import { classifyNonBird } from "./nonBirds";
import { recordSightingDay } from "./streaks";
import { syncSighting, syncSpecies, syncMeta, writeUserProfile } from "./cloudSync";
import { firebaseAuth } from "./firebase";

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
): Promise<number | null | undefined> {
  if (lat == null || lon == null) return null;      // no GPS → unknown tier
  const species = await getCachedSpeciesList(lat, lon, new Date(recordedAt));
  // No valid list loaded — can't determine occurrence.
  if (species.length === 0) return null;
  const hit = species.find((s) => s.scientificName === scientificName);
  // undefined = GPS OK but not in regional list → wild vagrant → legendary tier.
  // 0         = in list with explicit zero wild probability → captive tier.
  return hit?.probability;
}

async function fetchExoticCategory(
  speciesCode: string,
  lat: number,
  lon: number,
): Promise<"N" | "P" | "X" | null> {
  try {
    const res = await fetch(
      `/api/ebird/exotic?speciesCode=${encodeURIComponent(speciesCode)}&lat=${lat}&lon=${lon}`,
    );
    if (!res.ok) return null;
    const data = await res.json();
    return (data.exoticCategory as "N" | "P" | "X" | null) ?? null;
  } catch {
    return null;
  }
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
}): Promise<SaveResult> {
  // Non-bird detection: fetch image for display but skip collection save.
  const nonBird = classifyNonBird(args.commonName, args.scientificName);
  if (nonBird !== null) {
    const enrichment = await fetchSpeciesEnrichment(
      args.scientificName,
      args.commonName,
    );
    const { badge } = nonBird;
    const isNew = badge ? await unlockSecretBadge(badge.id) : false;
    return {
      scientificName: args.scientificName,
      commonName: args.commonName,
      imageUrl: enrichment.imageUrl ?? undefined,
      rarityTier: "unknown",
      isNewSpecies: false,
      isNonBird: true,
      newBadges: isNew && badge ? [badge] : [],
    };
  }

  const { city, country } = await reverseGeocode(args.lat, args.lon);

  const existing = await db().species.get(args.scientificName);
  const [probability, taxonomyRes] = await Promise.all([
    getProbabilityFor(args.scientificName, args.lat, args.lon, args.recordedAt),
    fetch(`/api/ebird/taxonomy?scientific=${encodeURIComponent(args.scientificName)}`).then(
      (r) => r.ok ? r.json() : { order: null, speciesCode: null },
    ).catch(() => ({ order: null, speciesCode: null })),
  ]);

  // Determine exotic category at this location (null if unknown or no key).
  const exoticCategory: "N" | "P" | "X" | null =
    args.lat != null && args.lon != null && taxonomyRes.speciesCode
      ? await fetchExoticCategory(taxonomyRes.speciesCode, args.lat, args.lon)
      : null;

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
    exoticCategory,
  };
  await db().sightings.add(sighting);

  // Derive rarity tier, but exotic (N/P/X) species must never land on
  // "captive" — BirdNET often returns probability=0 for naturalized species
  // it doesn't know are established locally (e.g. Egyptian Goose in Madrid).
  const baseTier = tierFromProbability(probability);
  const storedTier = existing?.rarityTier;
  const rarityTier: RarityTier =
    storedTier && storedTier !== "unknown" && !(exoticCategory && storedTier === "captive")
      ? storedTier
      : exoticCategory && baseTier === "captive"
        ? "rare"   // N/P/X with no BirdNET probability → treat as rare
        : baseTier;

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
    const enrichment = await fetchSpeciesEnrichment(args.scientificName, args.commonName);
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

  // Zoo species: probability=0 AND not classified as an exotic (N/P/X) species.
  // N/P/X birds have their own badges; captive-only animals go here instead.
  // Track unique species (not sightings) so re-catching the same zoo bird
  // doesn't inflate the counter.
  if (args.lat != null && probability === 0 && !exoticCategory) {
    const zooSpecies = new Set((await getMeta<string[]>("zooSpecies")) ?? []);
    if (!zooSpecies.has(args.scientificName)) {
      zooSpecies.add(args.scientificName);
      await setMeta("zooSpecies", Array.from(zooSpecies));
    }
  }

  const streak = await recordSightingDay(args.recordedAt);

  // Unlock tier-gated recording badges immediately, based on THIS sighting's
  // rarity — not a full collection scan, so re-catching the same species
  // at a different time never re-awards the badge.
  const tierBadgeIds: string[] = [];
  if (rarityTier === "rare")      { if (await unlockBadge("lucky_ear"))        tierBadgeIds.push("lucky_ear"); }
  if (rarityTier === "epic")      { if (await unlockBadge("eagle_eye"))         tierBadgeIds.push("eagle_eye"); }
  if (rarityTier === "legendary") { if (await unlockBadge("legend_whisperer"))  tierBadgeIds.push("legend_whisperer"); }

  const ctx = await buildContext(streak);
  const newBadgeIds = [...tierBadgeIds, ...await reconcileBadges(ctx)];
  const newBadges = newBadgeIds
    .map((id) => badgeById(id))
    .filter((b): b is BadgeDef => Boolean(b));

  // Mirror to Firestore in the background — non-blocking, safe to fail.
  syncSighting(sighting);
  syncSpecies(speciesRow);

  // Update the public profile counters.
  const fbUser = firebaseAuth().currentUser;
  if (fbUser) {
    Promise.all([db().species.count(), db().sightings.count()]).then(([totalSpecies, totalSightings]) => {
      writeUserProfile(fbUser.uid, {
        displayName: fbUser.displayName,
        photoURL: fbUser.photoURL,
        totalSpecies,
        totalSightings,
      }).catch(() => {});
    });
  }
  // Sync any newly earned badges and the updated streak.
  if (newBadgeIds.length > 0) {
    const earnedRow = await db().meta.get("earnedBadges");
    if (earnedRow) syncMeta("earnedBadges", earnedRow.value);
    // Also append to the timestamped unlock log so friends' feeds can surface
    // badge events. earnedBadges (the Set) has no timestamps and can't be
    // diffed reliably across reloads.
    const log = await appendBadgeUnlockLog(newBadgeIds, args.recordedAt);
    syncMeta("recentBadgeUnlocks", log);
  }
  syncMeta("streak", streak);

  return {
    scientificName: speciesRow.scientificName,
    commonName: speciesRow.commonName,
    imageUrl: speciesRow.imageUrl ?? undefined,
    rarityTier,
    isNewSpecies,
    newBadges,
  };
}
