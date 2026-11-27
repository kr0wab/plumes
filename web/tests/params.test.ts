import { describe, expect, it } from "vitest";

import { gridCell, haversineKm, week48 } from "@/lib/geo";
import { parseLatLon } from "@/lib/geoParams";
import { createRateLimiter } from "@/lib/rateLimit";
import { isConfident } from "@/lib/thresholds";

describe("parseLatLon", () => {
  it("accepts valid coordinates", () => {
    expect(parseLatLon("40.4", "-3.7")).toEqual({ lat: 40.4, lon: -3.7 });
  });

  it.each([
    [null, "1"],
    ["abc", "1"],
    ["91", "0"],
    ["0", "-181"],
    ["1&dist=500", "0"],
    ["Infinity", "0"],
  ])("rejects %s, %s", (lat, lon) => {
    expect(parseLatLon(lat, lon)).toBeNull();
  });
});

describe("week48", () => {
  it.each([
    [new Date(2026, 0, 1), 1],
    [new Date(2026, 0, 31), 4],
    [new Date(2026, 5, 15), 23],
    [new Date(2026, 11, 31), 48],
  ])("%s → week %i", (date, week) => {
    expect(week48(date)).toBe(week);
  });

  it("buckets nearby points into the same cache cell", () => {
    const d = new Date(2026, 4, 10);
    expect(gridCell(40.41, -3.71, d)).toBe(gridCell(40.45, -3.68, d));
  });
});

describe("haversineKm", () => {
  it("measures Madrid to Barcelona at about 505 km", () => {
    expect(haversineKm(40.4168, -3.7038, 41.3874, 2.1686)).toBeGreaterThan(495);
    expect(haversineKm(40.4168, -3.7038, 41.3874, 2.1686)).toBeLessThan(515);
  });
});

describe("isConfident", () => {
  const local = new Set(["Turdus merula"]);
  it("uses a lower bar for species known locally", () => {
    expect(isConfident({ scientificName: "Turdus merula", commonName: "", confidence: 0.35, startSec: 0, endSec: 3 }, local)).toBe(true);
    expect(isConfident({ scientificName: "Pica pica", commonName: "", confidence: 0.35, startSec: 0, endSec: 3 }, local)).toBe(false);
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit per window, per key", () => {
    const rl = createRateLimiter(2, 1000);
    expect([rl.hit("a", 0), rl.hit("a", 10), rl.hit("a", 20), rl.hit("b", 20)]).toEqual([true, true, false, true]);
    expect(rl.hit("a", 1000)).toBe(true);
  });
});
