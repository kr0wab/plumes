import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = await import("@/lib/db");
const { reconcileLocalOwner } = await import("@/lib/localOwner");

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const bird = {
  scientificName: "Turdus merula",
  commonName: "Eurasian Blackbird",
  imageUrl: null,
  imageAttribution: null,
  summary: null,
  sampleCallUrl: null,
  rarityTier: "common" as const,
  firstCaughtAt: "2026-11-03T08:00:00.000Z",
  totalCaught: 1,
};

async function seedDevice() {
  await db().species.put(bird);
  await db().sightings.add({
    scientificName: bird.scientificName,
    commonName: bird.commonName,
    confidence: 0.9,
    lat: null,
    lon: null,
    city: null,
    country: null,
    recordedAt: bird.firstCaughtAt,
    durationSec: 5,
  });
  await db().meta.bulkPut([
    { key: "earnedBadges", value: ["first_feathers"] },
    { key: "locale", value: "de" },
  ]);
}

beforeEach(async () => {
  store.clear();
  await Promise.all([db().sightings.clear(), db().species.clear(), db().meta.clear()]);
});

describe("reconcileLocalOwner", () => {
  it("lets the first account adopt a guest's birds", async () => {
    await seedDevice();
    expect(await reconcileLocalOwner("alice")).toBe("adopted");
    expect(await db().species.count()).toBe(1);
    expect(await db().sightings.count()).toBe(1);
  });

  it("leaves the owner's own birds alone on later sign-ins", async () => {
    await seedDevice();
    await reconcileLocalOwner("alice");
    expect(await reconcileLocalOwner("alice")).toBe("same");
    expect(await db().species.count()).toBe(1);
  });

  it("clears the previous account's birds when someone else signs in", async () => {
    await seedDevice();
    await reconcileLocalOwner("alice");

    expect(await reconcileLocalOwner("bob")).toBe("cleared");

    expect(await db().species.count()).toBe(0);
    expect(await db().sightings.count()).toBe(0);
    // Collection state goes (badges), the device's language choice stays.
    expect((await db().meta.toArray()).map((m) => m.key)).toEqual(["locale"]);
    // And the device now belongs to bob.
    expect(await reconcileLocalOwner("bob")).toBe("same");
  });

  it("runs once when several callers check at the same time", async () => {
    await seedDevice();
    await reconcileLocalOwner("alice");
    const results = await Promise.all([reconcileLocalOwner("bob"), reconcileLocalOwner("bob")]);
    expect(results).toEqual(["cleared", "cleared"]);
    // Bob's first catch after the swap must survive a late second check.
    await db().species.put(bird);
    expect(await reconcileLocalOwner("bob")).toBe("same");
    expect(await db().species.count()).toBe(1);
  });
});
