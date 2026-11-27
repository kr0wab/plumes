import { describe, expect, it } from "vitest";

import { scoreWeek, startOfWeek, weekKey } from "@/lib/weeklyScore";

describe("startOfWeek / weekKey", () => {
  it("goes back to Monday 00:00 local time", () => {
    const sunday = new Date(2026, 10, 8, 21, 30); // Sun 8 Nov 2026
    const monday = startOfWeek(sunday);
    expect([monday.getFullYear(), monday.getMonth(), monday.getDate(), monday.getHours()]).toEqual([2026, 10, 2, 0]);
    expect(weekKey(sunday)).toBe("2026-11-02");
    expect(weekKey(new Date(2026, 10, 9, 0, 5))).toBe("2026-11-09");
  });
});

describe("scoreWeek", () => {
  const cutoff = "2026-11-02T00:00:00.000Z";
  const species = new Map([
    ["Old common", { tier: "common", firstCaughtAt: "2026-01-01T00:00:00Z" }],
    ["New rare", { tier: "rare", firstCaughtAt: "2026-11-03T08:00:00Z" }],
    ["No GPS", { tier: "unknown", firstCaughtAt: "2026-11-03T08:00:00Z" }],
  ]);

  it("scores each sighting by tier and doubles only the first of a new species", () => {
    const sightings = [
      { scientificName: "New rare", recordedAt: "2026-11-04T08:00:00Z" },
      { scientificName: "New rare", recordedAt: "2026-11-03T08:00:00Z" },
      { scientificName: "Old common", recordedAt: "2026-11-03T09:00:00Z" },
      { scientificName: "No GPS", recordedAt: "2026-11-03T09:00:00Z" },
    ];
    expect(scoreWeek(sightings, species, cutoff)).toBe(3 * 2 + 3 + 1 + 0);
  });

  it("ignores sightings before the cutoff and species it doesn't know", () => {
    const sightings = [
      { scientificName: "Old common", recordedAt: "2026-11-01T23:59:00Z" },
      { scientificName: "Mystery bird", recordedAt: "2026-11-03T09:00:00Z" },
    ];
    expect(scoreWeek(sightings, species, cutoff)).toBe(0);
  });
});
