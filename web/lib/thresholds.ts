import type { Match } from "./api";

/** Minimum confidence for a species known to occur at the recording location. */
export const LOCAL_THRESHOLD = 0.3;

/** Minimum confidence for a species not in the local BirdNET species list. */
export const EXOTIC_THRESHOLD = 0.5;

/** Returns true if a match clears the confidence bar for its locality status. */
export function isConfident(match: Match, localSpecies: Set<string>): boolean {
  const threshold = localSpecies.has(match.scientificName)
    ? LOCAL_THRESHOLD
    : EXOTIC_THRESHOLD;
  return match.confidence >= threshold;
}
