"use client";

import { db, getMeta, requestPersistentStorage, setMeta, type RarityTier, type Sighting, type Species } from "./db";
import { ENRICH_TIMEOUT_MS, fetchSpeciesEnrichment, fetchSpeciesList } from "./api";
import { gridCell, week48 } from "./geo";
import { reverseGeocode } from "./reverseGeocode";
import { isAlwaysCaptive, isDomesticSpecies, RANGE_RADIUS_KM, resolveTier } from "./rarity";
import {
  buildContext,
  reconcileBadges,
  badgeById,
  unlockBadge,
  unlockSecretBadge,
  syncEarnedBadges,
  type BadgeDef,
} from "./badges";
import { classifyNonBird } from "./nonBirds";
import { recordSightingDay } from "./streaks";
import { publishWeeklyScore, syncSighting, syncSpecies, syncMeta, writeUserProfile } from "./cloudSync";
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

/** eBird nearby evidence: majority exotic tag and number of recent nearby reports. */
async function fetchNearbyStatus(
  speciesCode: string,
  lat: number,
  lon: number,
): Promise<{ exoticCategory: "N" | "P" | "X" | null; reports: number | null }> {
  try {
    const res = await fetch(
      `/api/ebird/exotic?speciesCode=${encodeURIComponent(speciesCode)}&lat=${lat}&lon=${lon}`,
      { signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS) },
    );
    if (!res.ok) return { exoticCategory: null, reports: null };
    const data = await res.json();
    return {
      exoticCategory: (data.exoticCategory as "N" | "P" | "X" | null) ?? null,
      reports: typeof data.reports === "number" ? data.reports : null,
    };
  } catch {
    return { exoticCategory: null, reports: null };
  }
}

/** GBIF records of the species within RANGE_RADIUS_KM; null if unavailable. */
async function fetchRangeRecords(
  scientificName: string,
  lat: number,
  lon: number,
): Promise<number | null> {
  try {
    const res = await fetch(
      `/api/gbif/range?scientific=${encodeURIComponent(scientificName)}&lat=${lat}&lon=${lon}&km=${RANGE_RADIUS_KM}`,
      { signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS) },
    );
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.records === "number" ? data.records : null;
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

  // Save the catch before any network lookup, so a slow connection or a closed
  // tab can't lose it. The provisional species row ("unknown" tier, no photo)
  // is filled in below and re-evaluated on the next catch if enrichment fails.
  const sighting: Sighting = {
    scientificName: args.scientificName,
    commonName: args.commonName,
    confidence: args.confidence,
    lat: args.lat,
    lon: args.lon,
    city: null,
    country: null,
    recordedAt: args.recordedAt,
    audioBlob: args.audioBlob,
    durationSec: args.durationSec,
    exoticCategory: null,
  };
  const { existing, sightingId } = await db().transaction("rw", db().sightings, db().species, async () => {
    const existing = await db().species.get(args.scientificName);
    const sightingId = await db().sightings.add(sighting);
    await db().species.put(
      existing
        ? { ...existing, totalCaught: existing.totalCaught + 1 }
        : {
            scientificName: args.scientificName,
            commonName: args.commonName,
            imageUrl: null,
            imageAttribution: null,
            summary: null,
            sampleCallUrl: null,
            rarityTier: "unknown",
            firstCaughtAt: args.recordedAt,
            totalCaught: 1,
          },
    );
    return { existing, sightingId };
  });
  requestPersistentStorage();

  const [{ city, country }, probability, taxonomyRes] = await Promise.all([
    reverseGeocode(args.lat, args.lon),
    getProbabilityFor(args.scientificName, args.lat, args.lon, args.recordedAt),
    fetch(`/api/ebird/taxonomy?scientific=${encodeURIComponent(args.scientificName)}`, {
      signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS),
    }).then(
      (r) => r.ok ? r.json() : { order: null, speciesCode: null },
    ).catch(() => ({ order: null, speciesCode: null })),
  ]);

  // eBird nearby evidence (null/unknown when no GPS or species code). Domestic
  // species skip it entirely so they can't earn Jailbreak/Naturalized/etc.
  const nearby =
    args.lat != null && args.lon != null && taxonomyRes.speciesCode && !isDomesticSpecies(args.scientificName)
      ? await fetchNearbyStatus(taxonomyRes.speciesCode, args.lat, args.lon)
      : { exoticCategory: null, reports: null };
  const exoticCategory = nearby.exoticCategory;

  Object.assign(sighting, { city, country, exoticCategory });
  await db().sightings.update(sightingId, { city, country, exoticCategory });

  // Rarity: BirdNET probability + eBird nearby evidence (see resolveTier). The
  // first real tier sticks, but "unknown"/"unconfirmed" are re-evaluated on the
  // next catch, and a stored "captive" is replaced for exotic (N/P/X) species.
  const storedTier = existing?.rarityTier;
  const sticky =
    storedTier &&
    storedTier !== "unknown" &&
    storedTier !== "unconfirmed" &&
    !(exoticCategory && storedTier === "captive");
  // Range check only when nothing else places the species here (not in BirdNET's
  // list, no nearby eBird reports, not exotic) and the tier isn't already fixed.
  const needsRange =
    args.lat != null &&
    args.lon != null &&
    probability === undefined &&
    !nearby.reports &&
    !exoticCategory &&
    !isAlwaysCaptive(args.scientificName) &&
    !sticky;
  const rangeRecords = needsRange
    ? await fetchRangeRecords(args.scientificName, args.lat as number, args.lon as number)
    : null;
  const rarityTier: RarityTier = isAlwaysCaptive(args.scientificName)
    ? "captive"
    : sticky
      ? storedTier
      : resolveTier({
          scientificName: args.scientificName,
          confidence: args.confidence,
          probability,
          reports: nearby.reports,
          exoticCategory,
          rangeRecords,
        });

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

  // Zoo species. N/P/X birds have their own badges; captive-only animals go here.
  // Track unique species (not sightings) so re-catching the same zoo bird
  // doesn't inflate the counter.
  // Any captive-tier result (zero BirdNET probability, or far outside its natural
  // range) counts, except domestic farm birds, which have Old MacDonald instead.
  if (args.lat != null && rarityTier === "captive" && !isDomesticSpecies(args.scientificName)) {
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
    // Friends can't read sightings, so the leaderboard shows the score we publish.
    publishWeeklyScore(fbUser.uid, { force: true }).catch((e) => console.warn("[cloudSync] weekly score publish failed", e));
  }
  // Sync any newly earned badges and the updated streak.
  if (newBadgeIds.length > 0) {
    await syncEarnedBadges(newBadgeIds, args.recordedAt);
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
