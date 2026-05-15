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

/** Read another user's public profile. Returns null if not found. */
export async function getPublicProfile(uid: string): Promise<PublicProfile | null> {
  try {
    const snap = await getDoc(doc(firebaseDB(), "users", uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch {
    return null;
  }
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
