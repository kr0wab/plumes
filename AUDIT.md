# Plumes audit and improvement plan

Audit date: 2026-11-09, at commit `9287fe0`.

The app is in decent shape for a solo project: typecheck is clean, translations are in full parity across en/es/fr, and coordinates are validated on most routes. The main risks are data loss on the client, an open and unthrottled inference endpoint, and no safety net (tests, CI, a passing lint).

**Scope.** The server routes, the BirdNET service, and the sync/storage layer were read in full; the pages were skimmed. Not covered: a production build, the running app, and the Firestore rules, which are not in the repo.

**Checks run.** `tsc --noEmit` passes. `eslint` fails with 22 errors and 9 warnings. `npm audit --omit=dev` reports 9 vulnerabilities (2 critical, 6 high, 1 moderate). There are no tests and no CI.

## Findings

### High

| # | Finding | Where |
|---|---|---|
| 1 | **A sighting can be lost before it is saved.** The recording is only written to IndexedDB after four network round-trips (geocode, taxonomy, species list, exotic check), most with no timeout. A hung request or closed tab loses it. | [sightings.ts:123-152](web/lib/sightings.ts) |
| 2 | **Account deletion wipes data before it knows the deletion will succeed.** Local and cloud data are deleted first; if Firebase then answers "requires recent login", the account survives with everything gone. | [profile/page.tsx:381-389](web/app/profile/page.tsx) |
| 3 | **The identify endpoint is open to anyone.** `/api/identify` has no auth, rate limit or size check, and the Cloud Run service is deployed `--allow-unauthenticated` with CORS `*`, so it can also be hit directly. This is a cost and abuse exposure. | [identify/route.ts](web/app/api/identify/route.ts), [cloudbuild.yaml](cloudbuild.yaml) |
| 4 | **Vulnerable dependencies.** `npm audit` reports 9 issues in the production tree, including `next` 16.2.4; the fix is 16.4.5. | [package.json](web/package.json) |
| 5 | **Firestore rules are not version-controlled.** The code relies on them to keep sightings (GPS) private while friends read `species` and `meta/earnedBadges`. Confirm that other `meta` docs, such as home location, are not readable by others. | — |
| 6 | **Audio lives only in IndexedDB, with no `navigator.storage.persist()` request.** Browsers can evict it (Safari does so after about a week of inactivity for non-installed sites), and the cloud holds no audio. | [db.ts](web/lib/db.ts) |

### Medium

| # | Finding | Where |
|---|---|---|
| 7 | **The full eBird taxonomy is probably re-downloaded on every request** in four routes. They rely on `next: { revalidate }`, but the comment in `speciesNames.ts` notes the payload exceeds Next's 2 MB fetch-cache limit. `/api/ebird/taxonomy` runs on every sighting save and once per species in the backfill. (Inferred from the code, not measured.) | [taxonomy](web/app/api/ebird/taxonomy/route.ts), [order-map](web/app/api/ebird/order-map/route.ts), [order-nearby](web/app/api/ebird/order-nearby/route.ts), [species-nearby](web/app/api/ebird/species-nearby/route.ts) |
| 8 | **BirdNET blocks its event loop.** `identify` is `async def` but runs ffmpeg and inference synchronously, so concurrent requests and `/healthz` queue behind it. ffmpeg has no timeout, `min_confidence` is unbounded, and `SpeciesList()` is rebuilt per request. | [app.py:128-177](birdnet/app.py) |
| 9 | **Keep-warm doesn't warm.** The documented scheduler job pings `/healthz`, which never loads the model; `/identify/warm` does the real work but nothing calls it (the Next route is a no-op). The first recording after idle may pay the ~30 s cold inference. | [cloudbuild.yaml](cloudbuild.yaml), [warm/route.ts](web/app/api/identify/warm/route.ts) |
| 10 | **Sync is last-write-wins and re-uploads everything daily.** A second device overwrites `totalCaught` and `firstCaughtAt`, and the daily backup rewrites every species, meta and sighting doc, so write volume grows with collection size. Restore uses `bulkAdd` with no dedupe, so restoring onto a device that already has sightings duplicates them. | [cloudSync.ts:125-263](web/lib/cloudSync.ts) |
| 11 | **Reverse geocode is unvalidated and poorly cached.** It is the one route not using `parseLatLon`, and coordinates aren't rounded, so nearly every call misses the CDN and hits Nominatim. | [reverse-geocode/route.ts](web/app/api/reverse-geocode/route.ts) |
| 12 | **Lint fails with 22 errors**: 9 setState-in-effect, 11 `Math.random` in render in `CelebrationModal`, 2 ref reads during render in the collection page. | — |
| 13 | **No tests, no CI.** Rarity tiers, badge logic, streaks and weekly scoring are pure functions and cheap to cover. | — |
| 14 | **No offline support.** There is a manifest but no service worker, in an app used outdoors where signal is poor. | — |
| 15 | **Pinch-zoom is disabled** (`maximumScale: 1`), an accessibility failure. No security headers or CSP are set. | [layout.tsx:60](web/app/layout.tsx), [next.config.ts](web/next.config.ts) |

### Low

- The root README still describes a local-only MVP with no accounts or cloud.
- `package.json` says 0.3.0 while the last release is 1.1.
- User-agent strings sent to Wikipedia and Nominatim still say "local dev".
- `/api/ebird/nearby` makes up to 20 uncached Wikipedia calls per request and has no try/catch.
- Error responses on the identify and species-list proxies include the upstream error message.
- The weekly score is client-published, so it is trivially forgeable; fine at friends scale.
- `.DS_Store` is tracked, `@types/leaflet` is in runtime deps, and `commitBatches` is dead code.
- `TIER_POINTS` is duplicated in the backfill script.
- Three pages are 700–1000 lines: profile, collection and landing.

## Improvement plan

### Phase 1 — Stop data loss and close the open door (about 1–2 days)

- [x] Save the sighting to IndexedDB first, then enrich in the background with timeouts (#1).
- [x] Reorder account deletion: re-authenticate, then delete cloud data, then the account, then local data (#2).
- [x] Upgrade `next` and run `npm audit fix` (#4).
- [x] Protect identify: require a Firebase ID token or a shared secret between Vercel and Cloud Run, add a per-IP rate limit and a size cap (#3).
- [x] Request persistent storage on first save (#6).
- [x] Commit `firestore.rules` and review them (#5).

### Phase 2 — Safety net (about 1 day)

- [x] Fix the 22 lint errors (#12).
- [x] Add Vitest for rarity, badges, streaks, scoring and `parseLatLon` (#13).
- [x] Add a GitHub Actions workflow running typecheck, lint, tests and build.

### Phase 3 — Performance and cost (about 1–2 days)

- [x] One shared in-memory taxonomy module (or a build-time JSON) for all four routes (#7).
- [x] BirdNET: plain `def` handlers or a threadpool, ffmpeg timeout, bounded params, singleton `SpeciesList`; point the scheduler at `/identify/warm` (#8, #9).
- [x] Validate and round reverse-geocode coordinates; add `s-maxage` to the eBird routes (#11).
- [x] Make the daily backup incremental: only rows changed since the last backup (#10).

### Phase 4 — Product (larger, pick by appetite)

- [ ] Offline mode: service worker for the shell, plus a queue that identifies recordings when signal returns (#14).
- [x] Dedupe sightings on restore (#10).
- [ ] Real multi-device sync: merge counters instead of overwriting (#10).
- [ ] Optional audio backup to cloud storage.
- [x] Re-enable zoom, add security headers, refresh the README (#15, low items).
- [ ] Split the largest pages (profile, collection, landing).

## Status (2026-11-28)

Phases 1 to 3 are implemented and live in production:

- The BirdNET service on Cloud Run refuses calls without the shared secret, and an older unprotected deployment was deleted.
- The Firestore rules are in `firestore.rules` and deployed. Profiles can be opened by id (share links) but the user collection can't be listed; profile writes only accept the known fields; sightings and home location stay owner-only. The weekly score is still computed on the client, so the rules only bound it (0 to 2000); a server-side score would be needed to prove it.

Still open, all in phase 4: offline mode, merging counters across devices, optional audio backup and splitting the largest pages.
