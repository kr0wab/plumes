"use client";

/**
 * Whose data is in this device's IndexedDB.
 *
 * The collection lives on the device, not in the account, so signing out and
 * signing in as someone else would otherwise hand the first person's birds to
 * the second (offering to upload them, or mixing them into theirs). We
 * remember which account the local data belongs to:
 *
 * - nobody yet (a guest's birds, or data from before this existed): the first
 *   account to sign in adopts it, so a guest can still back up what they have;
 * - the same account: nothing to do;
 * - a different account: that data is theirs, already mirrored to their cloud
 *   account, so it is cleared before the new account is used.
 */
import { db } from "./db";

const OWNER_KEY = "plumes-local-owner";

/** Meta rows that are device preferences, not collection data. */
const KEEP_META = new Set(["locale"]);

export type OwnerCheck = "same" | "adopted" | "cleared";

function readOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

function writeOwner(uid: string): void {
  try {
    localStorage.setItem(OWNER_KEY, uid);
  } catch {
    // Storage blocked — the check simply runs again next time.
  }
}

async function clearLocalData(): Promise<void> {
  const d = db();
  await d.transaction("rw", d.sightings, d.species, d.meta, async () => {
    await d.sightings.clear();
    await d.species.clear();
    const stale = (await d.meta.toArray()).map((m) => m.key).filter((k) => !KEEP_META.has(k));
    await d.meta.bulkDelete(stale);
  });
}

const inFlight = new Map<string, Promise<OwnerCheck>>();

/**
 * Make the device's data match the signed-in account. Safe to call from several
 * places at once (the home and profile pages both react to sign-in): callers
 * for the same account share one run. Await it before reading, backing up or
 * uploading local data.
 */
export function reconcileLocalOwner(uid: string): Promise<OwnerCheck> {
  const pending = inFlight.get(uid);
  if (pending) return pending;

  const run = (async (): Promise<OwnerCheck> => {
    const owner = readOwner();
    if (owner === uid) return "same";
    if (owner === null) {
      writeOwner(uid);
      return "adopted";
    }
    await clearLocalData();
    writeOwner(uid);
    return "cleared";
  })().finally(() => {
    // Not kept: a later sign-in on the same page must be checked again.
    inFlight.delete(uid);
  });
  inFlight.set(uid, run);
  return run;
}
