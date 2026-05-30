import type { BadgeDef } from "./badges";

// Secret badges earned by detecting non-bird sounds via BirdNET.
// isEarned is a no-op — these are unlocked via special detection, not reconciliation.
// These are intentionally not exported for listing — they only surface when earned.
export const SECRET_BADGES: BadgeDef[] = [
  // ── Sound / urban ──────────────────────────────────────────────────────────
  {
    id: "good_boy",
    title: "Good Boy",
    description: "Seems like your best friend tried to tell you something",
    emoji: "🐕",
    condition: "Record a dog barking.",
    isEarned: () => false,
  },
  {
    id: "wrong_app",
    title: "Wrong App",
    description: "This isn't WhatsApp. Your voice memo is safe though.",
    emoji: "🗣️",
    condition: "Record human vocal sounds.",
    isEarned: () => false,
  },
  {
    id: "gesundheit",
    title: "Gesundheit",
    description: "A sneeze, a cough, a sigh. Still not a bird.",
    emoji: "🤧",
    condition: "Record human non-vocal sounds.",
    isEarned: () => false,
  },
  {
    id: "impostor",
    title: "Impostor",
    description: "Nice try. The birds weren't fooled.",
    emoji: "🎵",
    condition: "Record a human whistling.",
    isEarned: () => false,
  },
  {
    id: "iron_eagle",
    title: "Iron Eagle",
    description: "A magnificent specimen. 0 to 100 in 3 seconds.",
    emoji: "✈️",
    condition: "Record an engine or motor sound.",
    isEarned: () => false,
  },
  {
    id: "scared_them_away",
    title: "Scared Them All Away",
    description: "Every bird within 2km just left.",
    emoji: "💥",
    condition: "Record fireworks.",
    isEarned: () => false,
  },
  {
    id: "heads_up",
    title: "Heads Up",
    description: "Gunshot detected nearby. Hunters may be in the area. Make yourself known.",
    emoji: "⚠️",
    condition: "Record a gunshot.",
    isEarned: () => false,
  },
  {
    id: "mechanical_wp",
    title: "Mechanical Woodpecker",
    description: "Relentless. Percussive. No feathers.",
    emoji: "🔧",
    condition: "Record power tools in use.",
    isEarned: () => false,
  },
  {
    id: "false_alarm",
    title: "False Alarm",
    description: "Close. But no beak.",
    emoji: "🚨",
    condition: "Record a siren.",
    isEarned: () => false,
  },
  // ── Mammals ────────────────────────────────────────────────────────────────
  {
    id: "canis_lupus",
    title: "Canis lupus",
    description: "Pensez-vous que l'hiver sera rude ?",
    emoji: "🐺",
    condition: "Record a wolf.",
    isEarned: () => false,
  },
  {
    id: "will_e",
    title: "Will E.",
    description: "Sponsored by ACME.",
    emoji: "🌵",
    condition: "Record a coyote.",
    isEarned: () => false,
  },
  {
    id: "forest_deer",
    title: "Forest Ghost",
    description: "White-tailed and quietly judging your technique.",
    emoji: "🦌",
    condition: "Record a deer.",
    isEarned: () => false,
  },
  {
    id: "squirrel_alarm",
    title: "Squirrel Alarm",
    description: "It saw you first. It always sees you first.",
    emoji: "🐿️",
    condition: "Record a squirrel or chipmunk.",
    isEarned: () => false,
  },
  // ── Amphibians ─────────────────────────────────────────────────────────────
  {
    id: "kermit",
    title: "Kermit",
    description: "You recorded a frog, but that's none of my business.",
    emoji: "🐸",
    condition: "Record a frog or toad.",
    isEarned: () => false,
  },

  // ── Insects ────────────────────────────────────────────────────────────────
  {
    id: "food",
    title: "Food",
    description: "Yummy! Food for birds!",
    emoji: "🍽️",
    condition: "Record an insect.",
    isEarned: () => false,
  },

  // ── Legacy / Alpha ─────────────────────────────────────────────────────────
  {
    id: "acanthis_cabaret",
    title: "Acanthis cabaret",
    emoji: "🥚",
    description: "Thanks for being a part of it since the beginning.",
    condition: "Used the app during the first release (v1.0).",
    hidden: true,
    isEarned: () => false,
  },
];

// ── Genus sets for efficient scientific-name matching ──────────────────────

/** BirdNET v2.4 non-bird amphibian genera */
const AMPHIBIAN_GENERA = new Set([
  "Acris",           // Cricket frogs
  "Anaxyrus",        // True toads (North America)
  "Dryophytes",      // Tree frogs
  "Eleutherodactylus", // Rain frogs
  "Gastrophryne",    // Narrowmouth toads
  "Hyliola",         // Spotted chorus frog
  "Incilius",        // Middle American toads
  "Lithobates",      // True frogs (North America)
  "Pseudacris",      // Chorus frogs
  "Scaphiopus",      // Spadefoot toads
  "Spea",            // Western spadefoot toads
]);

/** BirdNET v2.4 non-bird insect genera */
const INSECT_GENERA = new Set([
  "Allonemobius",    // Striped ground crickets
  "Amblycopypha",    // Rattler round-winged katydids
  "Anaxipha",        // Say's trigs
  "Apis",            // Honey bee
  "Atlanticus",      // Shieldback katydids
  "Conocephalus",    // Meadow katydids
  "Cyrtoxipha",      // Trig crickets
  "Eunemobius",      // Ground crickets
  "Gryllus",         // Field crickets
  "Microcentrum",    // Angular-winged katydids
  "Miogryllus",      // Sphagnous ground crickets
  "Neoconocephalus", // Cone-headed katydids
  "Neonemobius",     // Marsh ground crickets
  "Oecanthus",       // Tree crickets
  "Orchelimum",      // Meadow katydids
  "Orocharis",       // Jumping bush crickets
  "Phyllopalpus",    // Red-headed bush crickets
  "Pterophylla",     // True katydids
  "Scudderia",       // Bush katydids
]);

/** Extract the genus from a scientific name (first word). */
function genus(scientificName: string): string {
  return scientificName.split(" ")[0] ?? "";
}

/**
 * Non-bird genera that have no dedicated secret badge.
 * They still show "Not a bird" in the celebration screen and are excluded
 * from the collection, but don't unlock any badge.
 */
const NON_BIRD_GENERA_NO_BADGE = new Set([
  "Alouatta", // Howler monkey
]);

// ── Entry table ────────────────────────────────────────────────────────────

// Maps BirdNET v2.4 non-bird labels to badge ids.
// Tests are tried in order; first match wins.
const NON_BIRD_ENTRIES: Array<{
  test: (commonName: string, scientificName: string) => boolean;
  badgeId: string;
}> = [
  // Sound / urban labels (matched by common name, as BirdNET returns them)
  { test: (c) => /\bdog\b/i.test(c),                    badgeId: "good_boy" },
  { test: (c) => /human vocal/i.test(c),                badgeId: "wrong_app" },
  { test: (c) => /human non-vocal/i.test(c),            badgeId: "gesundheit" },
  { test: (c) => /human whistle/i.test(c),              badgeId: "impostor" },
  { test: (c) => /\bengine\b/i.test(c),                 badgeId: "iron_eagle" },
  { test: (c) => /fireworks/i.test(c),                  badgeId: "scared_them_away" },
  { test: (c) => /\bgun\b/i.test(c),                    badgeId: "heads_up" },
  { test: (c) => /power\s*tools/i.test(c),              badgeId: "mechanical_wp" },
  { test: (c) => /siren/i.test(c),                      badgeId: "false_alarm" },
  // Mammals — specific first, general Canis (wolf/coyote) last
  // (Dog is already caught above by the common-name "dog" test)
  { test: (_, s) => genus(s) === "Odocoileus",                                        badgeId: "forest_deer" },
  { test: (_, s) => genus(s) === "Sciurus" || genus(s) === "Tamias" || genus(s) === "Tamiasciurus", badgeId: "squirrel_alarm" },
  { test: (_, s) => s.startsWith("Canis lupus"),   badgeId: "canis_lupus" }, // wolf
  { test: (_, s) => s.startsWith("Canis latrans"), badgeId: "will_e" },     // coyote

  // Amphibians
  { test: (_, s) => AMPHIBIAN_GENERA.has(genus(s)),     badgeId: "kermit" },

  // Insects
  { test: (_, s) => INSECT_GENERA.has(genus(s)),        badgeId: "food" },
];

export type NonBirdResult =
  | { badge: BadgeDef }   // non-bird with a secret badge
  | { badge: null }       // non-bird, no badge (show "Not a bird", skip collection)
  | null;                 // real bird — add to collection normally

/**
 * Returns a NonBirdResult if the label is a non-bird sound, mammal, amphibian
 * or insect detected by BirdNET. Returns null if the species is a real bird.
 */
export function classifyNonBird(
  commonName: string,
  scientificName: string,
): NonBirdResult {
  // Sound labels with no badge (Environmental, Noise)
  if (/^(environmental|noise)$/i.test(commonName.trim())) {
    return { badge: null };
  }

  for (const { test, badgeId } of NON_BIRD_ENTRIES) {
    if (test(commonName, scientificName)) {
      const badge = SECRET_BADGES.find((b) => b.id === badgeId) ?? null;
      return { badge };
    }
  }

  // Catch-all for non-bird genera with no specific badge (e.g. Alouatta)
  if (NON_BIRD_GENERA_NO_BADGE.has(genus(scientificName))) {
    return { badge: null };
  }

  return null;
}
