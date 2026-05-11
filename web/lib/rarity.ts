import type { RarityTier } from "./db";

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
  unknown: { bg: "bg-zinc-200", ring: "ring-zinc-300", text: "text-zinc-700" },
};

export function compareTier(a: RarityTier, b: RarityTier): number {
  return TIER_ORDER.indexOf(a) - TIER_ORDER.indexOf(b);
}
