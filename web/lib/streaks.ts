import { db, getMeta, setMeta } from "./db";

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

export async function recordSightingDay(recordedAt: string): Promise<StreakState> {
  const day = utcDay(recordedAt);
  const state = await getStreak();
  let next: StreakState;

  if (state.lastDay === null) {
    next = { current: 1, longest: 1, lastDay: day };
  } else {
    const diff = dayDiff(state.lastDay, day);
    if (diff <= 0) {
      next = state; // same or earlier day — no change
    } else if (diff === 1) {
      const current = state.current + 1;
      next = {
        current,
        longest: Math.max(state.longest, current),
        lastDay: day,
      };
    } else {
      next = { current: 1, longest: Math.max(state.longest, 1), lastDay: day };
    }
  }

  await setMeta(KEY, next);
  return next;
}

