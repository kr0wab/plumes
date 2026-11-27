import { describe, expect, it } from "vitest";

import { nextStreak, type StreakState } from "@/lib/streaks";

const empty: StreakState = { current: 0, longest: 0, lastDay: null };

describe("nextStreak", () => {
  it("starts at 1", () => {
    expect(nextStreak(empty, "2026-11-02T08:00:00Z")).toEqual({ current: 1, longest: 1, lastDay: "2026-11-02" });
  });

  it("doesn't change on the same day or an earlier one", () => {
    const s = { current: 3, longest: 5, lastDay: "2026-11-02" };
    expect(nextStreak(s, "2026-11-02T23:00:00Z")).toBe(s);
    expect(nextStreak(s, "2026-11-01T10:00:00Z")).toBe(s);
  });

  it("extends on the next day and tracks the longest", () => {
    expect(nextStreak({ current: 5, longest: 5, lastDay: "2026-11-02" }, "2026-11-03T06:00:00Z")).toEqual({
      current: 6,
      longest: 6,
      lastDay: "2026-11-03",
    });
  });

  it("resets after a missed day but keeps the longest", () => {
    expect(nextStreak({ current: 4, longest: 7, lastDay: "2026-11-02" }, "2026-11-05T06:00:00Z")).toEqual({
      current: 1,
      longest: 7,
      lastDay: "2026-11-05",
    });
  });
});
