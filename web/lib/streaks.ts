import { getMeta, setMeta } from "./db";

const KEY = "streak";

export interface StreakState {
  current: number;
  longest: number;
  lastDay: string | null; // YYYY-MM-DD UTC
}

const EMPTY: StreakState = { current: 0, longest: 0, lastDay: null };

function utcDay(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toISOString().slice(0, 10);
}

function dayDiff(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export async function getStreak(): Promise<StreakState> {
  return (await getMeta<StreakState>(KEY)) ?? EMPTY;
}

/** Streak after a sighting on `recordedAt`'s UTC day (pure; see recordSightingDay). */
export function nextStreak(state: StreakState, recordedAt: string): StreakState {
  const day = utcDay(recordedAt);
  if (state.lastDay === null) return { current: 1, longest: Math.max(state.longest, 1), lastDay: day };
  const diff = dayDiff(state.lastDay, day);
  if (diff <= 0) return state; // same or earlier day — no change
  if (diff === 1) {
    const current = state.current + 1;
    return { current, longest: Math.max(state.longest, current), lastDay: day };
  }
  return { current: 1, longest: Math.max(state.longest, 1), lastDay: day };
}

export async function recordSightingDay(recordedAt: string): Promise<StreakState> {
  const next = nextStreak(await getStreak(), recordedAt);
  await setMeta(KEY, next);
  return next;
}
