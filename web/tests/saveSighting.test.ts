import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No signed-in user and no Firestore in these tests.
vi.mock("@/lib/firebase", () => ({ firebaseAuth: () => ({ currentUser: null }), googleProvider: {} }));
vi.mock("@/lib/cloudSync", () => ({
  getFollowing: async () => [],
  publishWeeklyScore: async () => 0,
  syncMeta: () => {},
  syncSighting: () => {},
  syncSpecies: () => {},
  writeUserProfile: async () => {},
}));

const { db } = await import("@/lib/db");
const { saveSighting } = await import("@/lib/sightings");

const args = {
  scientificName: "Turdus merula",
  commonName: "Eurasian Blackbird",
  confidence: 0.9,
  lat: 40.41,
  lon: -3.7,
  recordedAt: "2026-11-03T08:00:00.000Z",
  audioBlob: new Blob([new Uint8Array(10)], { type: "audio/webm" }),
  durationSec: 5,
};

beforeEach(async () => {
  await Promise.all([db().sightings.clear(), db().species.clear(), db().meta.clear(), db().geoCache.clear()]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saveSighting", () => {
  it("keeps the catch when every lookup fails (offline)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));

    const res = await saveSighting(args);

    expect(res.isNewSpecies).toBe(true);
    expect(await db().sightings.count()).toBe(1);
    const species = await db().species.get("Turdus merula");
    expect(species).toMatchObject({ commonName: "Eurasian Blackbird", totalCaught: 1, imageUrl: null });
  });

  it("stores the catch before any lookup answers", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    vi.stubGlobal("fetch", vi.fn(async () => { await gate; throw new TypeError("Failed to fetch"); }));

    const saving = saveSighting(args);
    await vi.waitFor(async () => expect(await db().sightings.count()).toBe(1));
    expect(await db().species.get("Turdus merula")).toMatchObject({ totalCaught: 1, rarityTier: "unknown" });

    release();
    await saving;
    expect(await db().sightings.count()).toBe(1);
  });

  it("counts a repeat catch once", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await saveSighting(args);
    const res = await saveSighting({ ...args, recordedAt: "2026-11-04T08:00:00.000Z" });

    expect(res.isNewSpecies).toBe(false);
    expect(await db().sightings.count()).toBe(2);
    expect((await db().species.get("Turdus merula"))?.totalCaught).toBe(2);
  });
});
