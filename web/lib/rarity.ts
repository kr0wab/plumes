import type { RarityTier } from "./db";

/**
 * Species that are overwhelmingly domestic or farmed. A detection is almost
 * always a farm/house bird, so it is always "captive" (never legendary) and
 * earns the Old MacDonald badge, whatever BirdNET/eBird say. Wild populations
 * exist for a few (junglefowl, peafowl in Asia, muscovy in the Neotropics) —
 * accepted trade-off; BirdNET can't tell wild from domestic.
 */
const DOMESTIC_SPECIES = new Set([
  "Gallus gallus",          // chicken / red junglefowl
  "Pavo cristatus",         // peafowl
  "Cairina moschata",       // muscovy duck
  "Anser cygnoides",        // swan goose / domestic Chinese goose
]);

export function isDomesticSpecies(scientificName: string): boolean {
  return DOMESTIC_SPECIES.has(scientificName);
}

/** Domestic species always get the captive tier. */
export function isAlwaysCaptive(scientificName: string): boolean {
  return DOMESTIC_SPECIES.has(scientificName);
}

/** GBIF search radius (km) used to judge whether a species is near its natural range. */
export const RANGE_RADIUS_KM = 1500;
/**
 * Fewer GBIF records (previous + current year) than this within the radius =
 * far outside the natural range. 12 was chosen from a test: catches boobies,
 * penguins, ostrich, macaw and African Grey; real vagrants/wild birds were all ≥ 29.
 */
export const MIN_RANGE_RECORDS = 12;

/** Minimum detection confidence to award legendary for a species with no local evidence. */
export const LEGENDARY_MIN_CONFIDENCE = 0.8;

/**
 * Tier for a species eBird confirms as wild nearby but that BirdNET's list
 * doesn't cover: the fewer recent nearby reports, the rarer.
 */
export function tierFromReports(reports: number): RarityTier {
  if (reports >= 10) return "uncommon";
  if (reports >= 4) return "rare";
  if (reports >= 2) return "epic";
  return "legendary";
}

/**
 * Combine BirdNET's regional probability with eBird nearby evidence.
 *
 * @param probability BirdNET probability: null = no GPS, undefined = not in the
 *   regional list, number = occurrence probability.
 * @param reports eBird reports within 25 km / 30 days; null = eBird unavailable.
 * @param exoticCategory N/P/X when most nearby reports carry that tag.
 * @param rangeRecords GBIF records within RANGE_RADIUS_KM; null = not checked or
 *   unavailable. Only used when nothing else places the species here.
 */
export function resolveTier(args: {
  scientificName: string;
  confidence: number;
  probability: number | null | undefined;
  reports: number | null;
  exoticCategory: "N" | "P" | "X" | null;
  rangeRecords?: number | null;
}): RarityTier {
  const { scientificName, confidence, probability, reports, exoticCategory, rangeRecords } = args;
  if (isAlwaysCaptive(scientificName)) return "captive";
  if (probability === null || Number.isNaN(probability)) return "unknown";

  // Exotic (naturalized/provisional/escaped): never captive/legendary — rare
  // unless BirdNET has a real probability for it.
  if (exoticCategory) {
    return probability === undefined || probability === 0
      ? "rare"
      : tierFromProbability(probability);
  }

  // eBird confirms it's being reported nearby: a wild bird in range.
  if (reports !== null && reports > 0) {
    return probability === undefined || probability === 0
      ? tierFromReports(reports)
      : tierFromProbability(probability);
  }

  // Nobody reported it nearby (or eBird unavailable).
  if (probability === undefined) {
    // Far from anywhere it normally lives: a zoo/escaped bird or a misID, not a vagrant.
    if (rangeRecords != null && rangeRecords < MIN_RANGE_RECORDS) return "captive";
    return confidence >= LEGENDARY_MIN_CONFIDENCE ? "legendary" : "unconfirmed";
  }
  return tierFromProbability(probability);
}

/**
 * Map a regional probability (BirdNET location filter) to a rarity tier.
 * Lower probability for the region/week → higher rarity.
 */
export function tierFromProbability(p: number | undefined | null): RarityTier {
  if (p === null) return "unknown";          // no GPS — can't determine region
  if (p === undefined) return "legendary";   // GPS OK but not in regional list — wild vagrant
  if (Number.isNaN(p)) return "unknown";
  if (p === 0) return "captive";             // in list, explicit zero wild probability
  if (p >= 0.25) return "common";
  if (p >= 0.08) return "uncommon";
  if (p >= 0.05) return "rare";
  if (p >= 0.035) return "epic";
  return "legendary";
}

export const TIER_ORDER: RarityTier[] = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "captive",
  "unconfirmed",
  "unknown",
];

export function tierLabel(tier: RarityTier): string {
  if (tier === "captive") return "In Captivity";
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

export const TIER_STYLES: Record<RarityTier, { bg: string; ring: string; text: string }> = {
  common: { bg: "bg-stone-200", ring: "ring-stone-300", text: "text-stone-700" },
  uncommon: { bg: "bg-emerald-200", ring: "ring-emerald-300", text: "text-emerald-800" },
  rare: { bg: "bg-sky-200", ring: "ring-sky-300", text: "text-sky-800" },
  epic: { bg: "bg-violet-200", ring: "ring-violet-300", text: "text-violet-800" },
  legendary: { bg: "bg-amber-200", ring: "ring-amber-400", text: "text-amber-900" },
  captive: { bg: "bg-teal-100", ring: "ring-teal-300", text: "text-teal-800" },
  unconfirmed: { bg: "bg-slate-100", ring: "ring-slate-300", text: "text-slate-600" },
  unknown: { bg: "bg-zinc-200", ring: "ring-zinc-300", text: "text-zinc-700" },
};

export function compareTier(a: RarityTier, b: RarityTier): number {
  return TIER_ORDER.indexOf(a) - TIER_ORDER.indexOf(b);
}
