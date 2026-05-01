import type { BadgeDef } from "./badges";

// Secret badges earned by detecting non-bird sounds via BirdNET.
// isEarned is a no-op — these are unlocked via special detection, not reconciliation.
// These are intentionally not exported for listing — they only surface when earned.
export const SECRET_BADGES: BadgeDef[] = [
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
];

// Maps BirdNET v2.4 non-bird labels (returned as commonName) to badge ids.
const NON_BIRD_ENTRIES: Array<{
  test: (commonName: string, scientificName: string) => boolean;
  badgeId: string;
}> = [
  { test: (c) => /\bdog\b/i.test(c),          badgeId: "good_boy" },
  { test: (c) => /human vocal/i.test(c),       badgeId: "wrong_app" },
  { test: (c) => /human non-vocal/i.test(c),   badgeId: "gesundheit" },
  { test: (c) => /human whistle/i.test(c),     badgeId: "impostor" },
  { test: (c) => /\bengine\b/i.test(c),        badgeId: "iron_eagle" },
  { test: (c) => /fireworks/i.test(c),         badgeId: "scared_them_away" },
  { test: (c) => /\bgun\b/i.test(c),           badgeId: "heads_up" },
  { test: (c) => /power\s*tools/i.test(c),     badgeId: "mechanical_wp" },
  { test: (c) => /siren/i.test(c),             badgeId: "false_alarm" },
];

/** Returns the matching secret badge, or null if the species is a real bird. */
export function classifyNonBird(
  commonName: string,
  scientificName: string,
): BadgeDef | null {
  for (const { test, badgeId } of NON_BIRD_ENTRIES) {
    if (test(commonName, scientificName)) {
      return SECRET_BADGES.find((b) => b.id === badgeId) ?? null;
    }
  }
  return null;
}
