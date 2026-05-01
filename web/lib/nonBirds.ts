import type { BadgeDef } from "./badges";

// Secret badges earned by detecting non-bird animals.
// isEarned is a no-op — these are unlocked via special detection, not reconciliation.
export const SECRET_BADGES: BadgeDef[] = [
  {
    id: "secret-dog",
    title: "Good Boy",
    description: "Seems like your best friend tried to tell you something",
    emoji: "🐕",
    isEarned: () => false,
  },
  {
    id: "secret-cat",
    title: "Schrödinger",
    description: "You caught a cat... or maybe not...",
    emoji: "🐱",
    isEarned: () => false,
  },
  {
    id: "secret-amphibian",
    title: "Kermit",
    description: "Maybe it was just a frog, but that's none of my business...",
    emoji: "🐸",
    isEarned: () => false,
  },
  {
    id: "secret-insect",
    title: "Food",
    description: "You detected food for birds, yummy!",
    emoji: "🐛",
    isEarned: () => false,
  },
];

const NON_BIRD_ENTRIES: Array<{
  test: (commonName: string, scientificName: string) => boolean;
  badgeId: string;
}> = [
  {
    test: (c, s) => /\bdog\b/i.test(c) || /canis\s+lupus/i.test(s),
    badgeId: "secret-dog",
  },
  {
    test: (c, s) => /\bcat\b/i.test(c) || /felis\s+catus/i.test(s),
    badgeId: "secret-cat",
  },
  {
    test: (c) => /\bfrog\b|\btoad\b|\bsalamander\b|\bnewt\b/i.test(c),
    badgeId: "secret-amphibian",
  },
  {
    test: (c) =>
      /\bcricket\b|\bcicada\b|\bgrasshopper\b|\binsect\b|\bmoth\b|\bbee\b|\bwasp\b/i.test(
        c,
      ),
    badgeId: "secret-insect",
  },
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
