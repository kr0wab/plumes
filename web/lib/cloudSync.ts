/**
 * Cloud sync — mirrors IndexedDB data to Firestore under /users/{uid}/.
 *
 * Design decisions:
 * - IndexedDB (Dexie) is always the local source of truth.
 * - Firestore is a cloud mirror written to in the background.
 * - Audio blobs are NOT synced (too large; no GCS for now).
 * - Sightings metadata (no blob) IS synced so the cloud holds a history.
 * - On restore we only pull species + meta; sightings need the blob to be useful locally.
 *
 * Firestore layout:
 *   /users/{uid}/species/{scientificName}   ← Species rows
 *   /users/{uid}/sightings/{sightingDocId}  ← Sighting metadata, no audioBlob
 *   /users/{uid}/meta/{key}                 ← Streaks, badges, home location, etc.
 */
import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  writeBatch,
  getCountFromServer,
  query,
  orderBy,
  limit,
  where,
} from "firebase/firestore";

import { firebaseAuth, firebaseDB } from "./firebase";
import { db, type Species, type Sighting, type MetaEntry } from "./db";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Stable Firestore document ID for a sighting (no blob, no auto-increment). */
function sightingDocId(s: Pick<Sighting, "recordedAt" | "scientificName">): string {
  // recordedAt is ISO 8601 (colons are fine in Firestore IDs); replace only slashes.
  return `${s.recordedAt}_${s.scientificName}`.replace(/\//g, "-");
}

/** Firestore document ID for a species (scientific names never contain /). */
function speciesDocId(scientificName: string): string {
  return scientificName.replace(/\//g, "-");
}

/** Firestore document ID for a meta key. */
function metaDocId(key: string): string {
  return key.replace(/\//g, "-");
}

function currentUid(): string | null {
  return firebaseAuth().currentUser?.uid ?? null;
}

// ─── Per-record fire-and-forget writes ───────────────────────────────────────

/**
 * Sync a single sighting (without audioBlob) to Firestore.
 * No-ops silently if the user is not signed in.
 */
export function syncSighting(sighting: Sighting): void {
  const uid = currentUid();
  if (!uid) return;
  const { audioBlob: _blob, id: _id, ...rest } = sighting;
  const ref = doc(firebaseDB(), "users", uid, "sightings", sightingDocId(sighting));
  setDoc(ref, rest).catch((e) => console.warn("[cloudSync] sighting write failed", e));
}

/**
 * Sync a single species row to Firestore.
 * No-ops silently if the user is not signed in.
 */
export function syncSpecies(species: Species): void {
  const uid = currentUid();
  if (!uid) return;
  const ref = doc(firebaseDB(), "users", uid, "species", speciesDocId(species.scientificName));
  setDoc(ref, species).catch((e) => console.warn("[cloudSync] species write failed", e));
}

/**
 * Sync a single meta key/value to Firestore.
 * No-ops silently if the user is not signed in.
 */
export function syncMeta(key: string, value: unknown): void {
  const uid = currentUid();
  if (!uid) return;
  const ref = doc(firebaseDB(), "users", uid, "meta", metaDocId(key));
  setDoc(ref, { key, value }).catch((e) => console.warn("[cloudSync] meta write failed", e));
}

/** Read one synced meta value straight from Firestore (e.g. on a new device). */
export async function getCloudMeta<T>(uid: string, key: string): Promise<T | undefined> {
  try {
    const snap = await getDoc(doc(firebaseDB(), "users", uid, "meta", metaDocId(key)));
    return snap.exists() ? (snap.data().value as T) : undefined;
  } catch {
    return undefined;
  }
}

// ─── Bulk operations ─────────────────────────────────────────────────────────

const BATCH_SIZE = 400; // Firestore limit is 500; stay well under it

type BatchOp = { ref: ReturnType<typeof doc>; data: object };

async function commitBatches(ops: BatchOp[]): Promise<void> {
  const fs = firebaseDB();
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const chunk = ops.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(fs);
    for (const { ref, data } of chunk) batch.set(ref, data);
    await batch.commit();
  }
}

export type SyncProgress = { done: number; total: number };

/**
 * Upload all local IndexedDB data (species + meta + sighting metadata) to Firestore.
 * Called on first sign-in when the user already has local data.
 */
export async function uploadLocalData(
  uid: string,
  onProgress?: (p: SyncProgress) => void,
): Promise<void> {
  const fs = firebaseDB();
  const [allSpecies, allMeta, allSightings] = await Promise.all([
    db().species.toArray(),
    db().meta.toArray(),
    db().sightings.toArray(),
  ]);

  const total = allSpecies.length + allMeta.length + allSightings.length;
  const ops: BatchOp[] = [];

  for (const s of allSpecies) {
    ops.push({ ref: doc(fs, "users", uid, "species", speciesDocId(s.scientificName)), data: s });
  }
  for (const m of allMeta) {
    ops.push({ ref: doc(fs, "users", uid, "meta", metaDocId(m.key)), data: m });
  }
  for (const sighting of allSightings) {
    const { audioBlob: _blob, id: _id, ...rest } = sighting;
    ops.push({ ref: doc(fs, "users", uid, "sightings", sightingDocId(sighting)), data: rest });
  }

  // Commit in chunks, reporting progress after each.
  let done = 0;
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const chunk = ops.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(fs);
    for (const { ref, data } of chunk) batch.set(ref, data);
    await batch.commit();
    done += chunk.length;
    onProgress?.({ done, total });
  }
}

/**
 * Restore species + meta from Firestore into the local IndexedDB.
 * Called on sign-in when the device has no local data.
 * Sightings are NOT restored (audio blobs are device-local only for now).
 */
export async function restoreFromCloud(
  uid: string,
  onProgress?: (p: SyncProgress) => void,
): Promise<void> {
  const fs = firebaseDB();
  const [speciesSnap, metaSnap, sightingsSnap] = await Promise.all([
    getDocs(collection(fs, "users", uid, "species")),
    getDocs(collection(fs, "users", uid, "meta")),
    getDocs(collection(fs, "users", uid, "sightings")),
  ]);

  const total = speciesSnap.size + metaSnap.size + sightingsSnap.size;
  let done = 0;

  const species = speciesSnap.docs.map((d) => d.data() as Species);
  await db().species.bulkPut(species);
  done += species.length;
  onProgress?.({ done, total });

  const meta = metaSnap.docs.map((d) => d.data() as MetaEntry);
  await db().meta.bulkPut(meta);
  done += meta.length;
  onProgress?.({ done, total });

  // Restore sighting metadata without audioBlob (audio is device-local only).
  // Use bulkAdd (not bulkPut) because sightings use ++id (auto-increment) and
  // the restored records have no id — bulkPut can't upsert without a key.
  const sightings = sightingsSnap.docs.map(
    (d) => d.data() as Omit<Sighting, "audioBlob" | "id">,
  );
  await db().sightings.bulkAdd(sightings as Sighting[], { allKeys: false }).catch(() => {});
  done += sightings.length;
  onProgress?.({ done, total });
}

/**
 * Permanently deletes all Firestore data for a user.
 * Subcollections (sightings, species, meta, following) are deleted in batches,
 * then the root /users/{uid} document is deleted last.
 * Call this before deleteUser(auth) so the user is still authenticated.
 */
export async function deleteUserData(uid: string): Promise<void> {
  const fs = firebaseDB();
  const SUBCOLLECTIONS = ["sightings", "species", "meta", "following"];

  // Firestore batches are capped at 500 ops. Delete each subcollection in
  // chunks so we stay under the limit regardless of collection size.
  for (const sub of SUBCOLLECTIONS) {
    const snap = await getDocs(collection(fs, "users", uid, sub));
    const refs = snap.docs.map((d) => d.ref);
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(fs);
      refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  }

  // Delete the root user document (public profile).
  await deleteDoc(doc(fs, "users", uid));
}

/**
 * Returns the number of species documents stored in Firestore for this user.
 * Used to detect "already has cloud data" vs "first upload".
 */
export async function getCloudSpeciesCount(uid: string): Promise<number> {
  try {
    const snap = await getCountFromServer(
      collection(firebaseDB(), "users", uid, "species"),
    );
    return snap.data().count;
  } catch {
    return 0;
  }
}

// ─── Public profile ───────────────────────────────────────────────────────────

export interface PublicProfile {
  displayName: string | null;
  photoURL: string | null;
  totalSpecies: number;
  totalSightings: number;
}

/**
 * Write (or update) the public profile document at /users/{uid}.
 * Called on sign-in and after every sighting save.
 */
export async function writeUserProfile(uid: string, profile: PublicProfile): Promise<void> {
  await setDoc(doc(firebaseDB(), "users", uid), profile, { merge: true });
}

/** Read another user's public profile. Returns null if not found or inaccessible. */
export async function getPublicProfile(uid: string): Promise<PublicProfile | null> {
  const snap = await getDoc(doc(firebaseDB(), "users", uid));
  return snap.exists() ? (snap.data() as PublicProfile) : null;
}

// ─── Following ────────────────────────────────────────────────────────────────

export interface FollowEntry extends PublicProfile {
  uid: string;
  followedAt: string;
}

/** Follow a user — writes to the current user's /following subcollection. */
export async function followUser(myUid: string, target: PublicProfile & { uid: string }): Promise<void> {
  const entry: Omit<FollowEntry, "uid"> = {
    displayName: target.displayName,
    photoURL: target.photoURL,
    totalSpecies: target.totalSpecies,
    totalSightings: target.totalSightings,
    followedAt: new Date().toISOString(),
  };
  await setDoc(doc(firebaseDB(), "users", myUid, "following", target.uid), entry);
}

/** Unfollow a user. */
export async function unfollowUser(myUid: string, targetUid: string): Promise<void> {
  await deleteDoc(doc(firebaseDB(), "users", myUid, "following", targetUid));
}

/** Get the list of users the current user follows. */
export async function getFollowing(myUid: string): Promise<FollowEntry[]> {
  const snap = await getDocs(collection(firebaseDB(), "users", myUid, "following"));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<FollowEntry, "uid">) }));
}

/** Check if the current user is following a given UID. */
export async function isFollowing(myUid: string, targetUid: string): Promise<boolean> {
  const snap = await getDoc(doc(firebaseDB(), "users", myUid, "following", targetUid));
  return snap.exists();
}

// ─── Friends activity feed ────────────────────────────────────────────────────

export type FriendEvent =
  | {
      kind: "species";
      at: string;                                      // species.firstCaughtAt
      friend: { uid: string; displayName: string | null; photoURL: string | null };
      species: Pick<Species, "scientificName" | "commonName" | "imageUrl" | "rarityTier">;
    }
  | {
      kind: "badge";
      at: string;                                      // earnedAt from log
      friend: { uid: string; displayName: string | null; photoURL: string | null };
      badgeId: string;
    };

const FRIEND_SPECIES_PER_FRIEND = 5;

/**
 * Build a chronologically-sorted feed of recent events from the people the
 * current user follows. Reads each friend's most recent species (ordered by
 * firstCaughtAt) and their recentBadgeUnlocks meta entry, merges, and slices.
 *
 * Cost: ~2 reads per friend (species page + badge log meta). At hobby scale
 * (<20 friends) easily within Firestore free tier.
 */
export async function fetchFriendsActivity(myUid: string, max = 10): Promise<FriendEvent[]> {
  const fs = firebaseDB();
  const friends = await getFollowing(myUid);
  if (friends.length === 0) return [];

  const perFriendResults = await Promise.all(
    friends.map(async (f): Promise<FriendEvent[]> => {
      const out: FriendEvent[] = [];
      const friendRef = { uid: f.uid, displayName: f.displayName, photoURL: f.photoURL };
      let latestSpeciesAt: string | null = null;

      // Recent first-catches.
      try {
        const snap = await getDocs(
          query(
            collection(fs, "users", f.uid, "species"),
            orderBy("firstCaughtAt", "desc"),
            limit(FRIEND_SPECIES_PER_FRIEND),
          ),
        );
        for (const d of snap.docs) {
          const s = d.data() as Species;
          out.push({
            kind: "species",
            at: s.firstCaughtAt,
            friend: friendRef,
            species: {
              scientificName: s.scientificName,
              commonName: s.commonName,
              imageUrl: s.imageUrl,
              rarityTier: s.rarityTier,
            },
          });
          if (!latestSpeciesAt || s.firstCaughtAt > latestSpeciesAt) {
            latestSpeciesAt = s.firstCaughtAt;
          }
        }
      } catch {}

      // Badge unlocks. Prefer the timestamped log written by saveSighting on
      // every new unlock. Fall back to the un-timestamped earnedBadges list
      // anchored to the friend's most recent catch — covers badges earned
      // before the log existed.
      try {
        const logSnap = await getDoc(doc(fs, "users", f.uid, "meta", "recentBadgeUnlocks"));
        if (logSnap.exists()) {
          const log = (logSnap.data() as { key: string; value: Array<{ badgeId: string; earnedAt: string }> }).value ?? [];
          for (const entry of log) {
            out.push({ kind: "badge", at: entry.earnedAt, friend: friendRef, badgeId: entry.badgeId });
          }
        } else if (latestSpeciesAt) {
          const earnedSnap = await getDoc(doc(fs, "users", f.uid, "meta", "earnedBadges"));
          if (earnedSnap.exists()) {
            const ids = ((earnedSnap.data() as { key: string; value: string[] }).value ?? []).slice(-3);
            // Stagger 1 min apart so multi-badge friends don't collapse into a
            // single timestamp. Cap at the 3 most recent so one friend with
            // many badges doesn't monopolize the feed.
            ids.forEach((id, i) => {
              const t = new Date(new Date(latestSpeciesAt!).getTime() - i * 60_000).toISOString();
              out.push({ kind: "badge", at: t, friend: friendRef, badgeId: id });
            });
          }
        }
      } catch {}

      return out;
    }),
  );

  const merged = perFriendResults.flat();
  merged.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return merged.slice(0, max);
}

// ─── Weekly composite-score leaderboard ──────────────────────────────────────

export interface LeaderboardEntry {
  uid: string;
  displayName: string | null;
  photoURL: string | null;
  score: number;
  isSelf: boolean;
}

/**
 * Points awarded per sighting by rarity tier. Every sighting scores points;
 * first-ever catches of a species earn a ×2 multiplier on that sighting.
 * unknown/captive earn nothing (no-GPS or zoo birds).
 */
const TIER_POINTS: Record<string, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 5,
  legendary: 10,
  unknown: 0,
  captive: 0,
};

/**
 * Returns the ISO timestamp for the most recent Monday 00:00:00 in the
 * caller's local timezone — used as the cutoff for the weekly leaderboard.
 * Each user gets evaluated against their own week boundary; for friends in
 * similar timezones (the typical case) this is indistinguishable from a
 * shared boundary.
 */
function startOfCurrentWeekISO(): string {
  const now = new Date();
  const day = now.getDay();           // 0 = Sunday … 6 = Saturday
  const daysBack = (day + 6) % 7;     // Mon→0, Tue→1, …, Sun→6
  const monday = new Date(now);
  monday.setDate(now.getDate() - daysBack);
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString();
}

/**
 * Friends-only weekly leaderboard.
 *
 * Scoring: every sighting recorded since Monday 00:00 (local time) earns
 * TIER_POINTS[rarityTier] points. Sightings where the species was caught for
 * the very first time (species.firstCaughtAt >= cutoff) earn ×2 on that
 * first sighting — subsequent repeat sightings of the same new species score
 * normally.
 *
 * Cost: 2 queries per participant (sightings + species). Easily within free tier.
 */
export async function fetchWeeklyRareLeaderboard(myUid: string): Promise<LeaderboardEntry[]> {
  const fs = firebaseDB();
  const cutoff = startOfCurrentWeekISO();

  const [friends, myProfile] = await Promise.all([
    getFollowing(myUid),
    getPublicProfile(myUid),
  ]);

  const participants: Array<{ uid: string; displayName: string | null; photoURL: string | null; isSelf: boolean }> = [];
  participants.push({
    uid: myUid,
    displayName: myProfile?.displayName ?? null,
    photoURL: myProfile?.photoURL ?? null,
    isSelf: true,
  });
  for (const f of friends) {
    participants.push({ uid: f.uid, displayName: f.displayName, photoURL: f.photoURL, isSelf: false });
  }

  const entries = await Promise.all(
    participants.map(async (p): Promise<LeaderboardEntry> => {
      try {
        // Fetch sightings this week + all species in parallel.
        const [sightingsSnap, speciesSnap] = await Promise.all([
          getDocs(
            query(
              collection(fs, "users", p.uid, "sightings"),
              where("recordedAt", ">=", cutoff),
              orderBy("recordedAt", "asc"), // asc so we hit the first sighting first
            ),
          ),
          getDocs(collection(fs, "users", p.uid, "species")),
        ]);

        // Build a map: scientificName → { tier, firstCaughtAt }
        const speciesMap = new Map<string, { tier: string; firstCaughtAt: string }>();
        for (const d of speciesSnap.docs) {
          const s = d.data() as Species;
          speciesMap.set(s.scientificName, {
            tier: s.rarityTier,
            firstCaughtAt: s.firstCaughtAt,
          });
        }

        // Score every sighting; ×2 for the first sighting of a brand-new species.
        let score = 0;
        const firstCatchBonusUsed = new Set<string>();
        for (const d of sightingsSnap.docs) {
          const sighting = d.data() as Pick<Sighting, "scientificName" | "recordedAt">;
          const sp = speciesMap.get(sighting.scientificName);
          if (!sp) continue;
          const pts = TIER_POINTS[sp.tier] ?? 0;
          const isFirstEver =
            sp.firstCaughtAt >= cutoff &&
            !firstCatchBonusUsed.has(sighting.scientificName);
          score += isFirstEver ? pts * 2 : pts;
          if (isFirstEver) firstCatchBonusUsed.add(sighting.scientificName);
        }

        return { uid: p.uid, displayName: p.displayName, photoURL: p.photoURL, score, isSelf: p.isSelf };
      } catch {
        return { uid: p.uid, displayName: p.displayName, photoURL: p.photoURL, score: 0, isSelf: p.isSelf };
      }
    }),
  );

  // Sort by score desc, then by display name for stable ties.
  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.displayName ?? "").localeCompare(b.displayName ?? "");
  });
  return entries;
}
