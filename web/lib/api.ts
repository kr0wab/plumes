"use client";

import { AppError, extensionFor } from "./recorder";

/**
 * Cap on each lookup made while saving a catch (photo, species list, eBird,
 * GBIF). A slow lookup only costs detail, never the catch itself.
 */
export const ENRICH_TIMEOUT_MS = 8000;

export interface Match {
  scientificName: string;
  commonName: string;
  confidence: number;
  startSec: number;
  endSec: number;
}

export interface IdentifyResponse {
  matches: Match[];
  durationSec: number;
}

export interface SpeciesEnrichment {
  scientificName: string;
  commonName: string;
  imageUrl: string | null;
  imageAttribution: string | null;
  summary: string | null;
  sampleCallUrl: string | null;
}

export interface SpeciesListEntry {
  scientificName: string;
  commonName: string;
  probability: number;
}

export async function postIdentify(
  blob: Blob,
  mimeType: string,
  meta: { lat: number | null; lon: number | null; recordedAt: string },
): Promise<IdentifyResponse> {
  const fd = new FormData();
  const ext = extensionFor(mimeType);
  fd.append("audio", blob, `recording.${ext}`);
  if (meta.lat != null) fd.append("lat", String(meta.lat));
  if (meta.lon != null) fd.append("lon", String(meta.lon));
  fd.append("recorded_at", meta.recordedAt);

  const res = await fetch("/api/identify", { method: "POST", body: fd });
  if (!res.ok) {
    if (res.status === 429) {
      throw new AppError("identifyBusy", "The identification service is busy — wait a moment and try again.", 429);
    }
    const text = await res.text();
    throw new AppError("identifyFailed", `Identify failed (${res.status}): ${text}`, res.status);
  }
  return (await res.json()) as IdentifyResponse;
}

export async function fetchSpeciesEnrichment(
  scientificName: string,
  commonName: string,
): Promise<SpeciesEnrichment> {
  const params = new URLSearchParams({
    scientific: scientificName,
    common: commonName,
  });
  const empty: SpeciesEnrichment = {
    scientificName,
    commonName,
    imageUrl: null,
    imageAttribution: null,
    summary: null,
    sampleCallUrl: null,
  };
  try {
    const res = await fetch(`/api/species?${params}`, { signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS) });
    if (!res.ok) return empty;
    return (await res.json()) as SpeciesEnrichment;
  } catch {
    // Offline or too slow: the catch is still saved, without photo or summary.
    return empty;
  }
}

export async function fetchSpeciesList(
  lat: number,
  lon: number,
  week: number,
): Promise<SpeciesListEntry[]> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    week: String(week),
  });
  try {
    const res = await fetch(`/api/species-list?${params}`, { signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS) });
    if (!res.ok) return [];
    const data = (await res.json()) as { species: SpeciesListEntry[] };
    return data.species ?? [];
  } catch {
    return [];
  }
}
