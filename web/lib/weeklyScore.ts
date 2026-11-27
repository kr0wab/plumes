/**
 * Weekly leaderboard scoring, kept free of Firestore so it can be tested.
 * scripts/backfill-weekly-scores.mjs repeats these rules; keep them in sync.
 */

/**
 * Points awarded per sighting by rarity tier. Every sighting scores points;
 * first-ever catches of a species earn a ×2 multiplier on that sighting.
 * captive (zoo/domestic/out-of-range birds) earn 1, like common; unknown/unconfirmed
 * earn nothing (no GPS or no evidence the bird is really there).
 */
export const TIER_POINTS: Record<string, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 5,
  legendary: 10,
  unknown: 0,
  captive: 1,
  unconfirmed: 0,
};

/** Most recent Monday 00:00 in the caller's local timezone. */
export function startOfWeek(now: Date = new Date()): Date {
  const daysBack = (now.getDay() + 6) % 7; // Mon→0, Tue→1, …, Sun→6
  const monday = new Date(now);
  monday.setDate(now.getDate() - daysBack);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/**
 * Identifies a week as the local date of its Monday ("2026-11-02").
 * Friends compare these keys, so a score published last week reads as 0 —
 * each user evaluates their own local week, which for friends in similar
 * timezones (the typical case) is the same week.
 */
export function weekKey(now: Date = new Date()): string {
  const m = startOfWeek(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(m.getDate())}`;
}

/**
 * Score for the sightings recorded since `cutoff` (ISO). Every sighting earns
 * TIER_POINTS for its species' tier; the first sighting of a species first
 * caught this week earns double. Sightings of unknown species score nothing.
 */
export function scoreWeek(
  sightings: Array<{ scientificName: string; recordedAt: string }>,
  species: Map<string, { tier: string; firstCaughtAt: string }>,
  cutoff: string,
): number {
  let score = 0;
  const bonusUsed = new Set<string>();
  const ordered = [...sightings].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  for (const s of ordered) {
    if (s.recordedAt < cutoff) continue;
    const sp = species.get(s.scientificName);
    if (!sp) continue;
    const pts = TIER_POINTS[sp.tier] ?? 0;
    const firstEver = sp.firstCaughtAt >= cutoff && !bonusUsed.has(s.scientificName);
    score += firstEver ? pts * 2 : pts;
    if (firstEver) bonusUsed.add(s.scientificName);
  }
  return score;
}
