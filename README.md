# plumes

A birdsong collection game: tap to record a bird's call, [BirdNET](https://birdnet.cornell.edu/) identifies the species, and it lands in your personal collection with a rarity tier from common to legendary. Badges, streaks, friends and a weekly ranking keep you going outside to listen.

Live at <https://plumesapp.vercel.app>. It runs in the browser, installs as a PWA, and ships to Android as a Trusted Web Activity. Available in English, Spanish, French and German.

![plumes demo: tap record, BirdNET names the bird, it joins your collection with its map, and badges and rankings on your profile](docs/demo.gif)

## Layout

| Path                 | What it is                                                         |
| -------------------- | ------------------------------------------------------------------ |
| `web/`               | Next.js 16 (App Router) + TS + Tailwind v4 app, deployed on Vercel |
| `birdnet/`           | FastAPI service wrapping `birdnetlib`, deployed on Cloud Run       |
| `android/`           | Android TWA wrapper around the web app                             |
| `cloudbuild.yaml`    | Builds and deploys the BirdNET service; one-time setup notes       |
| `docker-compose.yml` | Runs the BirdNET service locally on `:8000`                        |
| `firestore.rules`    | Firestore security rules (deployed with `firebase.json`)           |
| `AUDIT.md`           | Code audit from November 2026 and what was fixed                   |

## Running it locally

You need **Node 22+**, **npm**, and **Docker**.

```bash
# 1. Start the BirdNET inference service
docker compose up -d birdnet

# 2. Configure and start the web app
cd web
cp .env.local.example .env.local   # then fill in the keys you have
npm install
npm run dev
```

Open <http://localhost:3000> and grant microphone and (optional) location access.

Environment variables are described in `web/.env.local.example`. Without an eBird key, nearby sightings, hotspots and localized names are empty; without Firebase settings, sign-in and sync are off. Everything else works.

## Checks

From `web/`:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

CI runs the same steps on every push and pull request (`.github/workflows/ci.yml`).

To check the BirdNET service directly:

```bash
curl http://localhost:8000/healthz
curl -F audio=@/path/to/sample.wav http://localhost:8000/identify
```

## What's stored where

- **On the device (IndexedDB):** sightings with their audio, species, badges and streaks. This is the source of truth; the app asks the browser to keep it from being evicted.
- **In Firestore (signed-in users only):** a copy of species, sighting metadata (no audio), badges and streaks, plus a public profile with totals and the weekly score that friends can see.
- **Fetched on demand:** Wikipedia photos and summaries, eBird sightings and taxonomy, GBIF range data, xeno-canto reference calls (with `XENO_CANTO_KEY`), and Nominatim place names.

## Production notes

- The BirdNET service can require a shared secret (`BIRDNET_SHARED_SECRET`, set on both Vercel and Cloud Run) so only the web app can call it. Setup is in `cloudbuild.yaml`.
- `/api/identify` limits each client to 30 identifications per 10 minutes.
- A Cloud Scheduler job keeps BirdNET warm by calling `/identify/warm`; see `cloudbuild.yaml`.
- Firestore security rules live in `firestore.rules`. Deploy them with `firebase deploy --only firestore:rules`.

## Rights

The source code is published so it can be read. No open-source licence has been chosen yet, so all rights are reserved: please ask before reusing it.

The illustrations in `web/public/badges` and `web/public/backgrounds`, the icons and the plumes name and logo are not covered by any licence and may not be reused. Some illustrations are derived from licensed Getty Images and Unsplash pictures.

Bird identification uses the BirdNET model by the Cornell Lab of Ornithology and Chemnitz University of Technology, licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
