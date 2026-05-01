import { db, getMeta, setMeta, type RarityTier } from "./db";
import type { StreakState } from "./streaks";

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  emoji: string;
  isEarned: (ctx: BadgeContext) => boolean;
}

export interface BadgeContext {
  totalSightings: number;
  uniqueSpecies: number;
  rarestTier: RarityTier;
  streak: StreakState;
}

const TIER_RANK: Record<RarityTier, number> = {
  unknown: 0,
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

export const BADGES: BadgeDef[] = [
  {
    id: "first-bird",
    title: "First Feathers",
    emoji: "🐣",
    description: "Caught your very first bird.",
    isEarned: (c) => c.totalSightings >= 1,
  },
  {
    id: "five-species",
    title: "Apprentice Birder",
    emoji: "🪶",
    description: "Collected 5 unique species.",
    isEarned: (c) => c.uniqueSpecies >= 5,
  },
  {
    id: "twentyfive-species",
    title: "Field Naturalist",
    emoji: "🔭",
    description: "Collected 25 unique species.",
    isEarned: (c) => c.uniqueSpecies >= 25,
  },
  {
    id: "hundred-species",
    title: "Centurion",
    emoji: "💯",
    description: "Collected 100 unique species.",
    isEarned: (c) => c.uniqueSpecies >= 100,
  },
  {
    id: "first-rare",
    title: "Lucky Ear",
    emoji: "🍀",
    description: "Caught a Rare bird.",
    isEarned: (c) => TIER_RANK[c.rarestTier] >= TIER_RANK.rare,
  },
  {
    id: "first-epic",
    title: "Eagle Eye",
    emoji: "🦅",
    description: "Caught an Epic bird.",
    isEarned: (c) => TIER_RANK[c.rarestTier] >= TIER_RANK.epic,
  },
  {
    id: "first-legendary",
    title: "Legend Whisperer",
    emoji: "✨",
    description: "Caught a Legendary bird.",
    isEarned: (c) => TIER_RANK[c.rarestTier] >= TIER_RANK.legendary,
  },
  {
    id: "streak-3",
    title: "On a Roll",
    emoji: "🔥",
    description: "3-day catching streak.",
    isEarned: (c) => c.streak.longest >= 3,
  },
  {
    id: "streak-7",
    title: "Weekly Wing",
    emoji: "📅",
    description: "7-day catching streak.",
    isEarned: (c) => c.streak.longest >= 7,
  },
];

const EARNED_KEY = "earnedBadges";

export async function getEarned(): Promise<Set<string>> {
  const list = (await getMeta<string[]>(EARNED_KEY)) ?? [];
  return new Set(list);
}

export async function setEarned(ids: Set<string>): Promise<void> {
  await setMeta(EARNED_KEY, Array.from(ids));
}

export async function buildContext(streak: StreakState): Promise<BadgeContext> {
  const sightings = await db().sightings.toArray();
  const species = await db().species.toArray();
  const totalSightings = sightings.length;
  const uniqueSpecies = species.length;
  let rarestTier: RarityTier = "unknown";
  for (const s of species) {
    if (TIER_RANK[s.rarityTier] > TIER_RANK[rarestTier]) {
      rarestTier = s.rarityTier;
    }
  }
  return { totalSightings, uniqueSpecies, rarestTier, streak };
}

/** Returns badge ids newly earned since the last check. */
export async function reconcileBadges(ctx: BadgeContext): Promise<string[]> {
  const earned = await getEarned();
  const newly: string[] = [];
  for (const b of BADGES) {
    if (!earned.has(b.id) && b.isEarned(ctx)) {
      earned.add(b.id);
      newly.push(b.id);
    }
  }
  if (newly.length > 0) await setEarned(earned);
  return newly;
}

export function badgeById(id: string): BadgeDef | undefined {
  return BADGES.find((b) => b.id === id);
}

const SECRET_EARNED_KEY = "earnedSecretBadges";

export async function getEarnedSecrets(): Promise<Set<string>> {
  const list = (await getMeta<string[]>(SECRET_EARNED_KEY)) ?? [];
  return new Set(list);
}

async function setEarnedSecrets(ids: Set<string>): Promise<void> {
  await setMeta(SECRET_EARNED_KEY, Array.from(ids));
}

/** Returns true if the badge was newly unlocked (false = already had it). */
export async function unlockSecretBadge(id: string): Promise<boolean> {
  const earned = await getEarnedSecrets();
  if (earned.has(id)) return false;
  earned.add(id);
  await setEarnedSecrets(earned);
  return true;
}
