"use client";

import Dexie, { type Table } from "dexie";

export type RarityTier =
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary"
  | "captive"
  | "unconfirmed"
  | "unknown";

export interface Sighting {
  id?: number;
  scientificName: string;
  commonName: string;
  confidence: number;
  lat: number | null;
  lon: number | null;
  city: string | null;
  country: string | null;
  recordedAt: string; // ISO timestamp
  audioBlob?: Blob; // undefined for sightings restored from cloud (no audio stored remotely)
  durationSec: number;
  /** eBird exotic-species category at the recording location, if known. */
  exoticCategory?: "N" | "P" | "X" | null;
}

export interface GeoCacheEntry {
  cell: string; // `${roundLat},${roundLon}` (~1 km grid)
  city: string | null;
  country: string | null;
  countryCode?: string | null;  // ISO 3166-1 alpha-2 (optional for old entries)
  fetchedAt: string;
}

export interface Species {
  scientificName: string; // primary key
  commonName: string;
  imageUrl: string | null;
  imageAttribution: string | null;
  summary: string | null;
  sampleCallUrl: string | null;
  rarityTier: RarityTier;
  firstCaughtAt: string;
  totalCaught: number;
  order?: string | null;
}

export interface SpeciesListCache {
  cell: string; // `${roundLat},${roundLon},${week}`
  fetchedAt: string;
  species: Array<{
    scientificName: string;
    commonName: string;
    probability: number;
  }>;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

class PlumesDB extends Dexie {
  sightings!: Table<Sighting, number>;
  species!: Table<Species, string>;
  speciesListCache!: Table<SpeciesListCache, string>;
  geoCache!: Table<GeoCacheEntry, string>;
  meta!: Table<MetaEntry, string>;

  constructor() {
    super("plumes");
    this.version(1).stores({
      sightings: "++id, scientificName, recordedAt",
      species: "scientificName, rarityTier, firstCaughtAt",
      speciesListCache: "cell, fetchedAt",
      meta: "key",
    });
    // v2: add geoCache table; sightings gain optional city/country fields
    // (Dexie doesn't require migration for new fields on existing rows).
    this.version(2).stores({
      sightings: "++id, scientificName, recordedAt",
      species: "scientificName, rarityTier, firstCaughtAt",
      speciesListCache: "cell, fetchedAt",
      geoCache: "cell, fetchedAt",
      meta: "key",
    });
  }
}

let _db: PlumesDB | null = null;
export function db(): PlumesDB {
  if (!_db) _db = new PlumesDB();
  return _db;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db().meta.get(key);
  return row?.value as T | undefined;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  await db().meta.put({ key, value });
}

let persistRequested = false;

/**
 * Asks the browser not to evict this site's storage (recordings live only
 * here). Chrome grants it silently for engaged or installed sites; Safari and
 * Firefox may decide on their own. Best effort, once per page load.
 */
export function requestPersistentStorage(): void {
  if (persistRequested || typeof navigator === "undefined" || !navigator.storage?.persist) return;
  persistRequested = true;
  navigator.storage
    .persisted()
    .then((already) => (already ? true : navigator.storage.persist()))
    .catch(() => {});
}
