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

export async function recomputeStreakFromScratch(): Promise<StreakState> {
  const all = await db().sightings.toArray();
  const days = Array.from(
    new Set(all.map((s) => utcDay(s.recordedAt))),
  ).sort();
  if (days.length === 0) {
    await setMeta(KEY, EMPTY);
    return EMPTY;
  }

  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    if (dayDiff(days[i - 1], days[i]) === 1) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 1;
    }
  }

  const lastDay = days[days.length - 1];
  const today = utcDay(new Date());
  const current =
    dayDiff(lastDay, today) <= 1
      ? (() => {
          let r = 1;
          for (let i = days.length - 1; i > 0; i--) {
            if (dayDiff(days[i - 1], days[i]) === 1) r += 1;
            else break;
          }
          return r;
        })()
      : 0;

  const state: StreakState = { current, longest, lastDay };
  await setMeta(KEY, state);
  return state;
}
