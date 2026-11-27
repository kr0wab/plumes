#!/usr/bin/env node
/**
 * One-time backfill of each user's public `weeklyScore` for the current week.
 *
 * Friends can't read each other's sightings (security rules), so the weekly
 * ranking shows the score each user publishes on /users/{uid}. The app
 * publishes it whenever a user saves a sighting or opens the app — this script
 * covers sightings recorded before that shipped, using the Admin SDK (which
 * bypasses security rules) to compute and write every user's score at once.
 *
 * Credentials (never commit them):
 *   gcloud auth application-default login          # your Google account, or
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
 *
 * Usage (from web/):
 *   node --env-file=.env.local scripts/backfill-weekly-scores.mjs           # dry run: prints scores
 *   node --env-file=.env.local scripts/backfill-weekly-scores.mjs --write   # writes them
 *
 * The week runs from Monday 00:00 in TIME_ZONE, matching what users' devices
 * compute in that zone (see weekKey in lib/weeklyScore.ts).
 */
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const TIME_ZONE = process.env.PLUMES_TIME_ZONE ?? "Europe/Madrid";
const WRITE = process.argv.includes("--write");

// Keep in sync with TIER_POINTS in lib/weeklyScore.ts.
const TIER_POINTS = { common: 1, uncommon: 2, rare: 3, epic: 5, legendary: 10, unknown: 0, captive: 1, unconfirmed: 0 };

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) {
  console.error("No project id: run with --env-file=.env.local or set GOOGLE_CLOUD_PROJECT.");
  process.exit(1);
}

/** Wall-clock parts of `date` in `timeZone`. */
function zonedParts(date, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return parts;
}

/** UTC instant of `y-m-d 00:00` wall-clock time in `timeZone`. */
function zonedMidnightUTC(y, m, d, timeZone) {
  const guess = Date.UTC(y, m - 1, d); // midnight UTC that day
  const p = zonedParts(new Date(guess), timeZone);
  const asIfUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(guess - (asIfUTC - guess)); // shift by the zone's offset
}

/** Monday 00:00 of the current week in TIME_ZONE → { cutoffISO, weekKey }. */
function currentWeek() {
  const now = zonedParts(new Date(), TIME_ZONE);
  const dow = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(now.weekday);
  const monday = new Date(Date.UTC(+now.year, +now.month - 1, +now.day - dow));
  const y = monday.getUTCFullYear(), m = monday.getUTCMonth() + 1, d = monday.getUTCDate();
  const pad = (n) => String(n).padStart(2, "0");
  return { cutoffISO: zonedMidnightUTC(y, m, d, TIME_ZONE).toISOString(), weekKey: `${y}-${pad(m)}-${pad(d)}` };
}

/** Same scoring as scoreWeek in lib/weeklyScore.ts. */
async function scoreFor(db, uid, cutoffISO) {
  const [sightingsSnap, speciesSnap] = await Promise.all([
    db.collection(`users/${uid}/sightings`).where("recordedAt", ">=", cutoffISO).orderBy("recordedAt", "asc").get(),
    db.collection(`users/${uid}/species`).get(),
  ]);
  const species = new Map();
  for (const d of speciesSnap.docs) {
    const s = d.data();
    species.set(s.scientificName, { tier: s.rarityTier, firstCaughtAt: s.firstCaughtAt });
  }
  let score = 0;
  const bonusUsed = new Set();
  for (const d of sightingsSnap.docs) {
    const { scientificName } = d.data();
    const sp = species.get(scientificName);
    if (!sp) continue;
    const pts = TIER_POINTS[sp.tier] ?? 0;
    const firstEver = sp.firstCaughtAt >= cutoffISO && !bonusUsed.has(scientificName);
    score += firstEver ? pts * 2 : pts;
    if (firstEver) bonusUsed.add(scientificName);
  }
  return { score, sightings: sightingsSnap.size };
}

async function main() {
  initializeApp({ credential: applicationDefault(), projectId });
  const db = getFirestore();
  const { cutoffISO, weekKey } = currentWeek();
  console.log(`Project ${projectId} · week ${weekKey} (from ${cutoffISO}, ${TIME_ZONE}) · ${WRITE ? "WRITING" : "dry run"}\n`);

  // listDocuments also returns users who only have subcollections (no profile doc).
  const userRefs = await db.collection("users").listDocuments();
  let written = 0, skipped = 0;
  for (const ref of userRefs) {
    const profile = await ref.get();
    const { score, sightings } = await scoreFor(db, ref.id, cutoffISO);
    const name = profile.get("displayName") ?? "(no name)";
    const prev = profile.get("weeklyScore");
    const prevText = prev ? `${prev.score} (${prev.week})` : "—";

    // No profile doc → the user never signed in on a current build; don't create one.
    if (!profile.exists) {
      skipped++;
      console.log(`  skip   ${ref.id}  no public profile`);
      continue;
    }
    console.log(`  ${String(score).padStart(4)} pts  ${String(sightings).padStart(3)} sightings  ${name}  [was ${prevText}]`);
    if (WRITE) {
      await ref.set({ weeklyScore: { week: weekKey, score } }, { merge: true });
      written++;
    }
  }
  console.log(`\n${userRefs.length} users · ${WRITE ? `${written} written` : "nothing written (add --write)"} · ${skipped} skipped`);
}

function fail(e) {
  console.error(e?.message ?? e);
  if (/default credentials/i.test(String(e?.message))) {
    console.error("\nSign in first: gcloud auth application-default login");
  }
  process.exit(1);
}
// The Firestore client can throw credential errors outside main's promise.
process.on("uncaughtException", fail);
main().catch(fail);
