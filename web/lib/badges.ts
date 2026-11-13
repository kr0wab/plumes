import { db, getMeta, setMeta, type Species } from "./db";
import { getHomeLocation, haversineKm } from "./geo";
import { isDomesticSpecies } from "./rarity";
import { firebaseAuth } from "./firebase";
import { getFollowing, syncMeta } from "./cloudSync";
import type { StreakState } from "./streaks";

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  emoji: string;
  condition: string;
  hidden?: boolean;
  isEarned: (ctx: BadgeContext) => boolean;
}

export interface BadgeContext {
  totalSightings: number;
  uniqueSpecies: number;
  streak: StreakState;
  speciesByTier: { rare: number; epic: number; legendary: number };
  hoursOfCapture: number[];
  distinctCountries: string[];
  distinctCities: string[];
  speciesPerDay: Record<string, number>;
  /** Max unique species recorded on any single day that also had a pre-6am recording. */
  maxSpeciesOnEarlyDay: number;
  maxConfidence: number;
  totalRecordingMinutes: number;
  platinumSpeciesCount: number;
  species: Species[];
  /** eBird exotic-category counts — distinct species caught per tag. */
  exoticCaught: { N: number; P: number; X: number };
  speciesFarFromHome: number;
  /** Max distinct species in a 1-hour window within 100m (computed from GPS). */
  bestStationarySession: number;
  passerineCount: number;
  raptorCount: number;
  shorebirdsCount: number;
  waterfowlCount: number;
  introducedSpeciesCount: number;
  /** Number of users the current user follows (from Firestore). */
  friendCount: number;
  // ── Phase 2 — not yet computed, always 0/false (their badges are hidden) ──
  /** True if a wishlisted species was caught (needs wishlist feature). */
  wishlistCaught: number;
  /** True if top of the city species leaderboard this month (needs leaderboard). */
  isTopCityThisMonth: boolean;
  /** Sightings tagged as recorded during rain (needs weather API). */
  rainySightings: number;
  /** Sightings tagged as recorded in a dense urban area (needs urban-density data). */
  urbanSightings: number;
  /** Distinct species recorded on the same day as a followed friend (needs Firestore cross-ref). */
  sharedSpeciesWithFriend: number;
}

const PLATINUM_THRESHOLD = 10;

export const BADGES: BadgeDef[] = [
  // ── Collection milestones ──────────────────────────────────────────────────
  {
    id: "first_feathers",
    title: "First Feathers",
    emoji: "🐣",
    description: "Your very first catch. It begins.",
    condition: "Log your first sighting.",
    isEarned: (c) => c.totalSightings >= 1,
  },
  {
    id: "apprentice",
    title: "Apprentice Birder",
    emoji: "🪶",
    description: "5 species down. The ear is opening.",
    condition: "Identify 5 different species.",
    isEarned: (c) => c.uniqueSpecies >= 5,
  },
  {
    id: "field_naturalist",
    title: "Field Naturalist",
    emoji: "🔭",
    description: "25 species. You know what you're listening for.",
    condition: "Identify 25 different species.",
    isEarned: (c) => c.uniqueSpecies >= 25,
  },
  {
    id: "half_the_sky",
    title: "Half the Sky",
    emoji: "🌤️",
    description: "50 species. You stopped being a beginner a while ago.",
    condition: "Identify 50 different species.",
    isEarned: (c) => c.uniqueSpecies >= 50,
  },
  {
    id: "centurion",
    title: "Centurion",
    emoji: "💯",
    description: "100 species. Most people don't get here.",
    condition: "Identify 100 different species.",
    isEarned: (c) => c.uniqueSpecies >= 100,
  },
  {
    id: "world_lister",
    title: "World Lister",
    emoji: "🌍",
    description: "250 species. This is no longer a hobby.",
    condition: "Identify 250 different species.",
    isEarned: (c) => c.uniqueSpecies >= 250,
  },
  {
    id: "john_james_audubon",
    title: "John James Audubon",
    emoji: "📖",
    description: "500 species. You are the reference now.",
    condition: "Identify 500 different species.",
    isEarned: (c) => c.uniqueSpecies >= 500,
  },

  // ── Rarity hunters ─────────────────────────────────────────────────────────
  {
    id: "lucky_ear",
    title: "Lucky Ear",
    emoji: "🍀",
    description: "A rare bird trusted you with its song.",
    condition: "Record a strictly rare species.",
    // Awarded by unlockBadge() at recording time, not by reconciliation.
    isEarned: () => false,
  },
  {
    id: "eagle_eye",
    title: "Eagle Eye",
    emoji: "🦅",
    description: "Epic. Not everyone gets this close.",
    condition: "Record a strictly epic species.",
    isEarned: () => false,
  },
  {
    id: "legend_whisperer",
    title: "Legend Whisperer",
    emoji: "✨",
    description: "Legendary. Some birders never hear one.",
    condition: "Record a legendary species.",
    isEarned: () => false,
  },
  {
    id: "double_rare",
    title: "Two Birds, One Stone",
    emoji: "🎯",
    description: "Two rare birds in one session. The forest likes you.",
    condition: "Accumulate 2 rare species in your collection.",
    isEarned: (c) =>
      c.speciesByTier.rare + c.speciesByTier.epic + c.speciesByTier.legendary >= 2,
  },
  {
    id: "on_the_radar",
    title: "On the Radar",
    emoji: "📡",
    description: "You wished for it. It showed up.",
    condition: "Catch a species from your wishlist.",
    hidden: true,
    // TODO: Phase 2 — requires wishlist feature
    isEarned: (c) => c.wishlistCaught >= 1,
  },
  {
    id: "crystal_clear",
    title: "Crystal Clear",
    emoji: "💎",
    description: "95% confidence. Perfect conditions, perfect catch.",
    condition: "Get a detection with ≥95% confidence.",
    isEarned: (c) => c.maxConfidence >= 0.95,
  },

  // ── Streaks & dedication ───────────────────────────────────────────────────
  {
    id: "on_a_roll",
    title: "On a Roll",
    emoji: "🔥",
    description: "3 days straight. The habit is forming.",
    condition: "Log a sighting 3 days in a row.",
    isEarned: (c) => c.streak.current >= 3,
  },
  {
    id: "weekly_wing",
    title: "Weekly Wing",
    emoji: "📅",
    description: "7 days without missing a single one.",
    condition: "Maintain a 7-day sighting streak.",
    isEarned: (c) => c.streak.current >= 7,
  },
  {
    id: "month_of_birds",
    title: "Month of Birds",
    emoji: "🗓️",
    description: "30 days. This is who you are now.",
    condition: "Maintain a 30-day sighting streak.",
    isEarned: (c) => c.streak.current >= 30,
  },
  {
    id: "early_bird",
    title: "Early Bird",
    emoji: "🌅",
    description: "Before 7am. The best songs go to those who show up.",
    condition: "Record a sighting before 7am.",
    isEarned: (c) => c.hoursOfCapture.some((h) => h < 7),
  },
  {
    id: "night_owl",
    title: "Night Owl",
    emoji: "🦉",
    description: "Past midnight. Most people are asleep. Not you.",
    condition: "Record a sighting between 11pm and 4am.",
    isEarned: (c) => c.hoursOfCapture.some((h) => h >= 23 || h < 4),
  },
  {
    id: "dawn_chorus",
    title: "Dawn Chorus",
    emoji: "🌄",
    description: "3 species before sunrise. The world was yours.",
    condition: "Identify 3+ species in a day with a recording before 6am.",
    isEarned: (c) => c.maxSpeciesOnEarlyDay >= 3,
  },

  // ── Explorer & travel ──────────────────────────────────────────────────────
  {
    id: "birding_abroad",
    title: "Birding Abroad",
    emoji: "🗺️",
    description: "A new country, a new soundtrack.",
    condition: "Record sightings in at least 2 different countries.",
    isEarned: (c) => c.distinctCountries.length >= 2,
  },
  {
    id: "continental_drift",
    title: "Continental Drift",
    emoji: "🌎",
    description: "3 countries. Your list has no borders.",
    condition: "Record sightings in at least 3 different countries.",
    isEarned: (c) => c.distinctCountries.length >= 3,
  },
  {
    id: "local_legend",
    title: "Local Legend",
    emoji: "🏆",
    description: "More species than anyone in your city this month.",
    condition: "Top the species leaderboard in your city this month.",
    hidden: true,
    // TODO: Phase 2 — requires leaderboard/city comparison
    isEarned: (c) => c.isTopCityThisMonth === true,
  },
  {
    id: "field_trip",
    title: "Field Trip",
    emoji: "🚗",
    description: "10 species far from home. Worth the drive.",
    condition: "Identify 10 species more than 50km from home.",
    isEarned: (c) => c.speciesFarFromHome >= 10,
  },

  // ── Patience & craft ───────────────────────────────────────────────────────
  {
    id: "still_as_stone",
    title: "Still as a Stone",
    emoji: "🪨",
    description: "One spot. One hour. Five species. Pure patience.",
    condition: "Identify 5 species without moving more than 100m.",
    // TODO: Phase 2 — requires per-session location clustering
    isEarned: (c) => c.bestStationarySession >= 5,
  },
  {
    id: "passive_listener",
    title: "Passive Listener",
    emoji: "🎧",
    description: "2 hours of background listening. You trusted the app.",
    condition: "Accumulate 2 hours of total recording time.",
    hidden: true,
    isEarned: (c) => c.totalRecordingMinutes >= 120,
  },
  {
    id: "species_completed",
    title: "Here We Go Again",
    emoji: "🏅",
    description: "Platinum on a species. You know that bird by heart.",
    condition: "Catch the same species 10 times.",
    isEarned: (c) => c.platinumSpeciesCount >= 1,
  },

  // ── Taxonomy & families ────────────────────────────────────────────────────
  {
    id: "raptor_club",
    title: "Raptor Club",
    emoji: "🪖",
    description: "5 birds of prey. They don't come to you — you go to them.",
    condition: "Identify 5 raptor species (hawks, eagles, falcons, or owls).",
    isEarned: (c) => c.raptorCount >= 5,
  },
  {
    id: "songbird_savant",
    title: "Songbird Savant",
    emoji: "🎶",
    description: "20 passerines. The passerine ear is a rare thing.",
    condition: "Identify 20 passerine (perching bird) species.",
    isEarned: (c) => c.passerineCount >= 20,
  },
  {
    id: "shore_patrol",
    title: "For Shore",
    emoji: "🌊",
    description: "5 shorebirds or gulls. You've learned to love the mudflats.",
    condition: "Identify 5 shorebird or gull species (Charadriiformes).",
    isEarned: (c) => c.shorebirdsCount >= 5,
  },
  {
    id: "pond_watcher",
    title: "Pond Patrol",
    emoji: "🦆",
    description: "No duck is too big, no pond is too small!",
    condition: "Identify 5 waterfowl species (Anseriformes).",
    isEarned: (c) => c.waterfowlCount >= 5,
  },
  {
    id: "me_at_the_zoo",
    title: "Me at the Zoo",
    emoji: "🌴",
    description: "A captive bird far from its native range — impossible to find here in the wild.",
    condition: "Identify a species with no known wild occurrence at your location.",
    isEarned: (c) => c.introducedSpeciesCount >= 1,
  },

  {
    id: "old_macdonald",
    title: "Old MacDonald",
    emoji: "🚜",
    description: "This one lives on a farm. E-I-E-I-O.",
    condition: "Identify a domestic species (chicken, peafowl, etc.).",
    isEarned: (c) => c.species.some((sp) => isDomesticSpecies(sp.scientificName)),
  },

  // ── eBird exotic-species badges ────────────────────────────────────────────
  {
    id: "adopted_local",
    title: "Adopted Local",
    emoji: "🏡",
    description: "A naturalized species — introduced long ago, now fully at home here.",
    condition: "Identify an eBird-tagged Naturalized (N) species.",
    isEarned: (c) => c.exoticCaught.N >= 1,
  },
  {
    id: "under_review",
    title: "Under Review",
    emoji: "🔍",
    description: "Provisional status — science is still weighing in on this one.",
    condition: "Identify an eBird-tagged Provisional (P) species.",
    isEarned: (c) => c.exoticCaught.P >= 1,
  },
  {
    id: "jailbreak",
    title: "Jailbreak",
    emoji: "🔓",
    description: "An escapee living its best life outside the cage.",
    condition: "Identify an eBird-tagged Escapee (X) species.",
    isEarned: (c) => c.exoticCaught.X >= 1,
  },
  {
    id: "nevermore",
    title: "Nevermore",
    emoji: "🪶",
    description: "Lenore? No, just a stately Raven of the saintly days of yore.",
    condition: "Identify a Common Raven (Corvus corax).",
    isEarned: (c) => c.species.some((s) => s.scientificName === "Corvus corax"),
  },
  {
    id: "mockingbird",
    title: "Wow, is that a Mockingbird?",
    emoji: "🎤",
    description: "Duh, iS tHaT a MoCkiNgBiRd?",
    condition: "Identify a mockingbird (genus Mimus).",
    isEarned: (c) => c.species.some((s) => s.scientificName.startsWith("Mimus")),
  },
  {
    id: "woody",
    title: "Woody",
    emoji: "🪵",
    description: "Louder than your neighbour's renovation.",
    condition: "Identify a Pileated Woodpecker (Dryocopus pileatus).",
    isEarned: (c) => c.species.some((s) => s.scientificName === "Dryocopus pileatus"),
  },
  {
    id: "meep_meep",
    title: "Meep Meep",
    emoji: "💨",
    description: "Even Wile E. Coyote didn't caught it!",
    condition: "Identify a roadrunner (genus Geococcyx).",
    isEarned: (c) => c.species.some((s) => s.scientificName.startsWith("Geococcyx")),
  },

  // ── Recording milestones ───────────────────────────────────────────────────
  {
    id: "trigger_happy",
    title: "Trigger Happy",
    emoji: "📸",
    description: "The record button is basically your best friend now.",
    condition: "Log 100 sightings.",
    isEarned: (c) => c.totalSightings >= 100,
  },
  {
    id: "sound_hound",
    title: "Sound Hound",
    emoji: "🎙️",
    description: "You've heard things most birders only dream of.",
    condition: "Log 500 sightings.",
    isEarned: (c) => c.totalSightings >= 500,
  },
  {
    id: "the_archives",
    title: "The Archives",
    emoji: "📼",
    description: "At this point, you ARE the field recording.",
    condition: "Log 1 000 sightings.",
    isEarned: (c) => c.totalSightings >= 1000,
  },

  // ── Social ─────────────────────────────────────────────────────────────────
  {
    id: "flock_together",
    title: "Flock Together",
    emoji: "🪺",
    description: "Birds of a feather. You know the rest.",
    condition: "Follow at least 3 friends.",
    isEarned: (c) => c.friendCount >= 3,
  },
  {
    id: "top_of_the_pecking_order",
    title: "Top of the Pecking Order",
    emoji: "👑",
    description: "This week, the roost is yours.",
    condition: "Win the weekly species contest among friends.",
    hidden: true,
    // TODO: Phase 2 — "winning" must be evaluated at week close (scheduled job),
    // not by being the live leader at view time (too easy). Hidden until then.
    isEarned: () => false,
  },
  {
    id: "great_minds",
    title: "Great Minds",
    emoji: "🤝",
    description: "Same bird, same day, different ears.",
    condition: "Record the same species as a friend on the same day.",
    hidden: true,
    // TODO: Phase 2 — requires Firestore cross-referencing of friends' daily species
    isEarned: (c) => c.sharedSpeciesWithFriend >= 1,
  },

  // ── Environment ────────────────────────────────────────────────────────────
  {
    id: "singing_in_the_rain",
    title: "Singing in the Rain",
    emoji: "☔",
    description: "The birds don't mind the weather. Neither do you.",
    condition: "Identify a bird while it's raining.",
    hidden: true,
    // TODO: Phase 2 — requires a weather API to tag sightings as rainy
    isEarned: (c) => c.rainySightings >= 1,
  },
  {
    id: "city_slicker",
    title: "City Slicker",
    emoji: "🏙️",
    description: "Concrete jungle where dreams are made of — birds too.",
    condition: "Identify a bird in a dense urban area.",
    hidden: true,
    // TODO: Phase 2 — requires urban-density data for the sighting location
    isEarned: (c) => c.urbanSightings >= 1,
  },

];

const EARNED_KEY = "earnedBadges";
const RECENT_UNLOCKS_KEY = "recentBadgeUnlocks";
const RECENT_UNLOCKS_CAP = 20;

export async function getEarned(): Promise<Set<string>> {
  const list = (await getMeta<string[]>(EARNED_KEY)) ?? [];
  return new Set(list);
}

export async function setEarned(ids: Set<string>): Promise<void> {
  await setMeta(EARNED_KEY, Array.from(ids));
}

export interface BadgeUnlockEntry {
  badgeId: string;
  earnedAt: string;  // ISO 8601
}

/**
 * Append newly-earned badges to a rolling log of (badgeId, earnedAt) entries.
 * The log is capped at RECENT_UNLOCKS_CAP entries and used by the feed page
 * to surface friend-unlock events (badge IDs alone have no timestamp).
 */
export async function appendBadgeUnlockLog(badgeIds: string[], earnedAt: string): Promise<BadgeUnlockEntry[]> {
  const existing = (await getMeta<BadgeUnlockEntry[]>(RECENT_UNLOCKS_KEY)) ?? [];
  const entries: BadgeUnlockEntry[] = badgeIds.map((id) => ({ badgeId: id, earnedAt }));
  const merged = [...entries, ...existing].slice(0, RECENT_UNLOCKS_CAP);
  await setMeta(RECENT_UNLOCKS_KEY, merged);
  return merged;
}

async function computeSpeciesFarFromHome(
  sightings: Array<{ scientificName: string; lat: number | null; lon: number | null }>,
): Promise<number> {
  const home = await getHomeLocation();
  if (!home) return 0;
  const farSpecies = new Set<string>();
  for (const s of sightings) {
    if (s.lat != null && s.lon != null && haversineKm(home.lat, home.lon, s.lat, s.lon) > 50) {
      farSpecies.add(s.scientificName);
    }
  }
  return farSpecies.size;
}

/**
 * Max distinct species recorded within a single "stationary session": any 1-hour
 * window in which all recordings stayed within 100m of an anchor sighting.
 * Powers the "Still as a Stone" badge. O(n²) but n is small (hobby scale).
 */
function computeBestStationarySession(
  sightings: Array<{ scientificName: string; lat: number | null; lon: number | null; recordedAt: string }>,
): number {
  const located = sightings.filter(
    (s): s is typeof s & { lat: number; lon: number } => s.lat != null && s.lon != null,
  );
  const HOUR_MS = 60 * 60 * 1000;
  let best = 0;
  for (const anchor of located) {
    const t0 = new Date(anchor.recordedAt).getTime();
    const nearby = new Set<string>();
    for (const s of located) {
      const dt = new Date(s.recordedAt).getTime() - t0;
      if (dt >= 0 && dt <= HOUR_MS && haversineKm(anchor.lat, anchor.lon, s.lat, s.lon) <= 0.1) {
        nearby.add(s.scientificName);
      }
    }
    if (nearby.size > best) best = nearby.size;
  }
  return best;
}

/** Number of users the current user follows (0 if signed out or offline). */
async function computeFriendCount(): Promise<number> {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) return 0;
  try {
    return (await getFollowing(uid)).length;
  } catch {
    return 0;
  }
}

export async function buildContext(streak: StreakState): Promise<BadgeContext> {
  const [sightings, species] = await Promise.all([
    db().sightings.toArray(),
    db().species.toArray(),
  ]);

  // Rarity aggregations
  const speciesByTier = { rare: 0, epic: 0, legendary: 0 };
  for (const s of species) {
    if (s.rarityTier === "rare") speciesByTier.rare++;
    else if (s.rarityTier === "epic") speciesByTier.epic++;
    else if (s.rarityTier === "legendary") speciesByTier.legendary++;
  }

  // Sighting-level aggregations
  const hoursOfCapture: number[] = [];
  const countriesSet = new Set<string>();
  const citiesSet = new Set<string>();
  const speciesPerDayRaw: Record<string, Set<string>> = {};
  const earlyDays = new Set<string>(); // days with ≥1 recording before 6am
  let maxConfidence = 0;
  let totalDurationSec = 0;
  // Exotic: track distinct species per category.
  const exoticNSpecies = new Set<string>();
  const exoticPSpecies = new Set<string>();
  const exoticXSpecies = new Set<string>();

  for (const s of sightings) {
    const hour = new Date(s.recordedAt).getHours();
    hoursOfCapture.push(hour);
    if (s.country) countriesSet.add(s.country);
    if (s.city) citiesSet.add(s.city);
    if (s.confidence > maxConfidence) maxConfidence = s.confidence;
    totalDurationSec += s.durationSec;

    const day = s.recordedAt.slice(0, 10);
    (speciesPerDayRaw[day] ??= new Set()).add(s.scientificName);
    if (hour < 6) earlyDays.add(day);

    if (s.exoticCategory === "N") exoticNSpecies.add(s.scientificName);
    else if (s.exoticCategory === "P") exoticPSpecies.add(s.scientificName);
    else if (s.exoticCategory === "X") exoticXSpecies.add(s.scientificName);
  }

  const speciesPerDay: Record<string, number> = {};
  for (const [day, set] of Object.entries(speciesPerDayRaw)) {
    speciesPerDay[day] = set.size;
  }

  const maxSpeciesOnEarlyDay =
    earlyDays.size === 0
      ? 0
      : Math.max(...[...earlyDays].map((d) => speciesPerDayRaw[d]?.size ?? 0));

  const platinumSpeciesCount = species.filter(
    (s) => s.totalCaught >= PLATINUM_THRESHOLD,
  ).length;

  return {
    totalSightings: sightings.length,
    uniqueSpecies: species.length,
    streak,
    speciesByTier,
    hoursOfCapture,
    distinctCountries: Array.from(countriesSet),
    distinctCities: Array.from(citiesSet),
    speciesPerDay,
    maxSpeciesOnEarlyDay,
    maxConfidence,
    totalRecordingMinutes: totalDurationSec / 60,
    platinumSpeciesCount,
    species,
    exoticCaught: {
      N: exoticNSpecies.size,
      P: exoticPSpecies.size,
      X: exoticXSpecies.size,
    },
    friendCount: await computeFriendCount(),
    bestStationarySession: computeBestStationarySession(sightings),
    // Phase 2 — always 0/false until implemented (their badges are hidden)
    wishlistCaught: 0,
    isTopCityThisMonth: false,
    rainySightings: 0,
    urbanSightings: 0,
    sharedSpeciesWithFriend: 0,
    speciesFarFromHome: await computeSpeciesFarFromHome(sightings),
    passerineCount: species.filter((s) => s.order === "Passeriformes").length,
    raptorCount: species.filter((s) =>
      s.order === "Accipitriformes" ||
      s.order === "Falconiformes" ||
      s.order === "Strigiformes"
    ).length,
    shorebirdsCount: species.filter((s) => s.order === "Charadriiformes").length,
    waterfowlCount: species.filter((s) => s.order === "Anseriformes").length,
    introducedSpeciesCount: ((await getMeta<string[]>("zooSpecies")) ?? []).length,
  };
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

/**
 * Unlock a regular BADGE by event (bypasses reconciliation).
 * Use for badges that must be awarded at recording time, not by collection scan.
 * Returns true if newly unlocked.
 */
export async function unlockBadge(id: string): Promise<boolean> {
  const earned = await getEarned();
  if (earned.has(id)) return false;
  earned.add(id);
  await setEarned(earned);
  return true;
}

/**
 * Mirror newly-earned badge IDs to Firestore: the earnedBadges set (for the
 * public profile) and the timestamped unlock log (for friends' feeds).
 */
export async function syncEarnedBadges(badgeIds: string[], earnedAt: string): Promise<void> {
  const earnedRow = await db().meta.get(EARNED_KEY);
  if (earnedRow) syncMeta(EARNED_KEY, earnedRow.value);
  const log = await appendBadgeUnlockLog(badgeIds, earnedAt);
  syncMeta(RECENT_UNLOCKS_KEY, log);
}

/** Returns true if the badge was newly unlocked (false = already had it). */
export async function unlockSecretBadge(id: string): Promise<boolean> {
  const earned = await getEarnedSecrets();
  if (earned.has(id)) return false;
  earned.add(id);
  await setEarnedSecrets(earned);
  // Keep the account's copy current — otherwise a later restore from the
  // cloud brings back the list from the first sign-in and drops this badge.
  syncMeta(SECRET_EARNED_KEY, Array.from(earned));
  return true;
}
