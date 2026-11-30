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
import { reconcileLocalOwner } from "./localOwner";
import { scoreWeek, startOfWeek, weekKey } from "./weeklyScore";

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

async function commitBatches(ops: BatchOp[], onCommitted?: (done: number) => void): Promise<void> {
  const fs = firebaseDB();
  let done = 0;
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const chunk = ops.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(fs);
    for (const { ref, data } of chunk) batch.set(ref, data);
    await batch.commit();
    done += chunk.length;
    onCommitted?.(done);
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
    ops.push({ ref: doc(fs, "users", uid, "meta", metaDocId(m.key)), data: await mergeWithCloudList(uid, m) });
  }
  for (const sighting of allSightings) {
    const { audioBlob: _blob, id: _id, ...rest } = sighting;
    ops.push({ ref: doc(fs, "users", uid, "sightings", sightingDocId(sighting)), data: rest });
  }

  await commitBatches(ops, (done) => onProgress?.({ done, total }));
  markBackedUp(uid);
}

/**
 * Upload what changed since the last backup: sightings recorded since then
 * (with a day of overlap for clock skew and late saves), the species those
 * sightings touched, and all meta entries (a handful of small docs). Keeps
 * the daily backup's writes proportional to recent activity, not to the size
 * of the collection.
 */
async function uploadRecentData(uid: string, sinceMs: number): Promise<void> {
  const fs = firebaseDB();
  const since = new Date(sinceMs - BACKUP_OVERLAP_MS).toISOString();
  const sightings = await db().sightings.where("recordedAt").aboveOrEqual(since).toArray();
  const names = [...new Set(sightings.map((s) => s.scientificName))];
  const [species, meta] = await Promise.all([db().species.bulkGet(names), db().meta.toArray()]);

  const ops: BatchOp[] = [];
  for (const s of species) {
    if (s) ops.push({ ref: doc(fs, "users", uid, "species", speciesDocId(s.scientificName)), data: s });
  }
  for (const m of meta) {
    ops.push({ ref: doc(fs, "users", uid, "meta", metaDocId(m.key)), data: await mergeWithCloudList(uid, m) });
  }
  for (const sighting of sightings) {
    const { audioBlob: _blob, id: _id, ...rest } = sighting;
    ops.push({ ref: doc(fs, "users", uid, "sightings", sightingDocId(sighting)), data: rest });
  }
  await commitBatches(ops);
  markBackedUp(uid);
}

/**
 * Badge lists are unioned with the account's copy before uploading, so a
 * device with fewer badges (a second phone, a reinstall) never removes any.
 * The merged list is kept locally too.
 */
async function mergeWithCloudList(uid: string, entry: MetaEntry): Promise<MetaEntry> {
  if (!MERGED_LIST_KEYS.has(entry.key) || !Array.isArray(entry.value)) return entry;
  const snap = await getDoc(doc(firebaseDB(), "users", uid, "meta", metaDocId(entry.key)));
  const cloud = snap.exists() ? (snap.data() as MetaEntry).value : [];
  const merged = Array.from(new Set<unknown>([...entry.value, ...(Array.isArray(cloud) ? cloud : [])]));
  if (merged.length === entry.value.length) return entry;
  const updated = { ...entry, value: merged };
  await db().meta.put(updated);
  return updated;
}

// ─── Automatic backup ────────────────────────────────────────────────────────

const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const BACKUP_OVERLAP_MS = 24 * 60 * 60 * 1000;
const lastBackupKey = (uid: string) => `plumes-last-backup:${uid}`;

function markBackedUp(uid: string): void {
  try {
    localStorage.setItem(lastBackupKey(uid), String(Date.now()));
  } catch {
    // Storage blocked — we'll just back up again next time.
  }
}

/**
 * Full backup of this device to the account, at most once a day. Catches
 * what per-recording sync misses (offline recordings, failed writes).
 *
 * Only runs on a device already in step with the account. The first upload,
 * a restore, or a device/cloud mismatch are the user's call — the profile
 * page asks — and a dismissed upload prompt is respected.
 */
export async function autoBackup(uid: string): Promise<void> {
  // Never back up another account's birds into this one.
  await reconcileLocalOwner(uid);
  let last: number;
  try {
    if (localStorage.getItem(`plumes-sync-dismissed:${uid}`)) return;
    last = Number(localStorage.getItem(lastBackupKey(uid)) ?? 0);
    if (Date.now() - last < BACKUP_INTERVAL_MS) return;
  } catch {
    return;
  }
  const [localCount, cloudCount] = await Promise.all([db().species.count(), getCloudSpeciesCount(uid)]);
  if (localCount === 0 || cloudCount === 0 || cloudCount > localCount + 2) return;
  // Never backed up from this device (or storage was cleared): send everything once.
  if (!last) await uploadLocalData(uid);
  else await uploadRecentData(uid, last);
}

/** Meta keys holding badge id lists, merged instead of overwritten on restore. */
const MERGED_LIST_KEYS = new Set(["earnedBadges", "earnedSecretBadges"]);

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

  // Badge lists are merged (union) rather than overwritten: the device may
  // have unlocked badges the cloud copy doesn't know about yet.
  const meta = await Promise.all(
    metaSnap.docs.map(async (d) => {
      const entry = d.data() as MetaEntry;
      if (!MERGED_LIST_KEYS.has(entry.key) || !Array.isArray(entry.value)) return entry;
      const local = (await db().meta.get(entry.key))?.value;
      const merged = new Set<unknown>([...(Array.isArray(local) ? local : []), ...entry.value]);
      return { ...entry, value: Array.from(merged) };
    }),
  );
  await db().meta.bulkPut(meta);
  done += meta.length;
  onProgress?.({ done, total });

  // Restore sighting metadata without audioBlob (audio is device-local only).
  // Use bulkAdd (not bulkPut) because sightings use ++id (auto-increment) and
  // the restored records have no id — bulkPut can't upsert without a key.
  // Skip sightings this device already has (same moment and species), so a
  // restore onto a device with data doesn't duplicate them.
  const local = await db().sightings.toArray();
  const have = new Set(local.map((s) => sightingDocId(s)));
  const sightings = sightingsSnap.docs
    .map((d) => d.data() as Omit<Sighting, "audioBlob" | "id">)
    .filter((s) => !have.has(sightingDocId(s)));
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

/** A user's leaderboard score for one week (keyed by its Monday, local date). */
export interface WeeklyScore {
  week: string;
  score: number;
}

export interface PublicProfile {
  displayName: string | null;
  photoURL: string | null;
  totalSpecies: number;
  totalSightings: number;
  /** Published by the user themself — friends can't read their sightings. */
  weeklyScore?: WeeklyScore;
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
 * The signed-in user's own weekly score, from their own Firestore data (which
 * includes sightings from all their devices). Reads this week's sightings and
 * only the species among them, not the whole collection.
 *
 * Only works for `uid` = the current user: security rules keep sightings
 * (GPS + audio) private, so friends' scores come from their published
 * `weeklyScore` instead (see publishWeeklyScore).
 */
async function computeOwnWeeklyScore(uid: string): Promise<number> {
  const fs = firebaseDB();
  const cutoff = startOfWeek().toISOString();
  const sightingsSnap = await getDocs(
    query(collection(fs, "users", uid, "sightings"), where("recordedAt", ">=", cutoff)),
  );
  const sightings = sightingsSnap.docs.map((d) => d.data() as Pick<Sighting, "scientificName" | "recordedAt">);
  const names = [...new Set(sightings.map((s) => s.scientificName))];
  const speciesDocs = await Promise.all(
    names.map((n) => getDoc(doc(fs, "users", uid, "species", speciesDocId(n)))),
  );
  const species = new Map<string, { tier: string; firstCaughtAt: string }>();
  for (const d of speciesDocs) {
    if (!d.exists()) continue;
    const s = d.data() as Species;
    species.set(s.scientificName, { tier: s.rarityTier, firstCaughtAt: s.firstCaughtAt });
  }
  return scoreWeek(sightings, species, cutoff);
}

/** Opening the app or the profile re-publishes at most this often. */
const PUBLISH_THROTTLE_MS = 15 * 60 * 1000;
const lastPublishKey = (uid: string) => `plumes-score-published:${uid}`;

/**
 * Compute the current user's weekly score and publish it on their public
 * profile (/users/{uid}.weeklyScore), which friends can read. After a new
 * sighting pass `force`; routine calls (app open, profile view) reuse a score
 * published in the last 15 minutes for the same week instead of re-reading.
 */
export async function publishWeeklyScore(uid: string, { force = false } = {}): Promise<number> {
  const week = weekKey();
  if (!force) {
    try {
      const last = JSON.parse(localStorage.getItem(lastPublishKey(uid)) ?? "null") as
        | { week: string; score: number; at: number }
        | null;
      if (last && last.week === week && Date.now() - last.at < PUBLISH_THROTTLE_MS) return last.score;
    } catch {
      // Unreadable cache: just recompute.
    }
  }
  const score = await computeOwnWeeklyScore(uid);
  const weeklyScore: WeeklyScore = { week, score };
  await setDoc(doc(firebaseDB(), "users", uid), { weeklyScore }, { merge: true });
  try {
    localStorage.setItem(lastPublishKey(uid), JSON.stringify({ week, score, at: Date.now() }));
  } catch {
    // Storage blocked: the next call recomputes.
  }
  return score;
}

/**
 * Friends-only weekly leaderboard: your own score computed live (and
 * re-published), friends' scores read from their public profiles.
 *
 * Cost: 2 queries for you + 1 profile read per friend.
 */
export async function fetchWeeklyRareLeaderboard(myUid: string): Promise<LeaderboardEntry[]> {
  const week = weekKey();
  const [friends, myProfile] = await Promise.all([
    getFollowing(myUid),
    getPublicProfile(myUid),
  ]);

  const self = (async (): Promise<LeaderboardEntry> => {
    let score = 0;
    try {
      score = await publishWeeklyScore(myUid);
    } catch (e) {
      console.warn("[leaderboard] could not score self", e);
    }
    return { uid: myUid, displayName: myProfile?.displayName ?? null, photoURL: myProfile?.photoURL ?? null, score, isSelf: true };
  })();

  const others = friends.map(async (f): Promise<LeaderboardEntry> => {
    let score = 0;
    try {
      const published = (await getPublicProfile(f.uid))?.weeklyScore;
      // A score from an earlier week (friend hasn't been active since) counts as 0.
      if (published?.week === week) score = published.score;
    } catch (e) {
      console.warn("[leaderboard] could not read score for", f.uid, e);
    }
    return { uid: f.uid, displayName: f.displayName, photoURL: f.photoURL, score, isSelf: false };
  });

  const entries = await Promise.all([self, ...others]);

  // Sort by score desc, then by display name for stable ties.
  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.displayName ?? "").localeCompare(b.displayName ?? "");
  });
  return entries;
}
