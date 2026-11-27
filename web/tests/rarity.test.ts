import { describe, expect, it } from "vitest";

import { LEGENDARY_MIN_CONFIDENCE, MIN_RANGE_RECORDS, resolveTier, tierFromProbability, tierFromReports } from "@/lib/rarity";

const base = { scientificName: "Turdus merula", confidence: 0.9, reports: null, exoticCategory: null } as const;

describe("tierFromProbability", () => {
  it.each([
    [null, "unknown"],
    [undefined, "legendary"],
    [Number.NaN, "unknown"],
    [0, "captive"],
    [0.5, "common"],
    [0.25, "common"],
    [0.1, "uncommon"],
    [0.06, "rare"],
    [0.04, "epic"],
    [0.01, "legendary"],
  ] as const)("%s → %s", (p, tier) => {
    expect(tierFromProbability(p)).toBe(tier);
  });
});

describe("tierFromReports", () => {
  it.each([
    [1, "legendary"],
    [2, "epic"],
    [4, "rare"],
    [10, "uncommon"],
  ] as const)("%i reports → %s", (n, tier) => {
    expect(tierFromReports(n)).toBe(tier);
  });
});

describe("resolveTier", () => {
  it("is always captive for domestic species", () => {
    expect(resolveTier({ ...base, scientificName: "Gallus gallus", probability: 0.5 })).toBe("captive");
  });

  it("is unknown without GPS", () => {
    expect(resolveTier({ ...base, probability: null })).toBe("unknown");
  });

  it("never makes an exotic species captive or legendary", () => {
    expect(resolveTier({ ...base, probability: 0, exoticCategory: "N" })).toBe("rare");
    expect(resolveTier({ ...base, probability: undefined, exoticCategory: "X" })).toBe("rare");
    expect(resolveTier({ ...base, probability: 0.5, exoticCategory: "N" })).toBe("common");
  });

  it("uses eBird reports when BirdNET's list misses the species", () => {
    expect(resolveTier({ ...base, probability: undefined, reports: 3 })).toBe("epic");
  });

  it("treats a species far outside its range as captive", () => {
    expect(resolveTier({ ...base, probability: undefined, rangeRecords: MIN_RANGE_RECORDS - 1 })).toBe("captive");
  });

  it("needs high confidence for legendary without local evidence", () => {
    expect(resolveTier({ ...base, probability: undefined, confidence: LEGENDARY_MIN_CONFIDENCE })).toBe("legendary");
    expect(resolveTier({ ...base, probability: undefined, confidence: LEGENDARY_MIN_CONFIDENCE - 0.01 })).toBe("unconfirmed");
  });
});
