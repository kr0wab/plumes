# plumes

A "Pokémon Go for birds": tap to record a bird's call, [BirdNET](https://birdnet.cornell.edu/) identifies the species, and it lands in your personal collection — with rarity tiers, badges and streaks.

This MVP runs entirely on your own machine: a small Python service hosts BirdNET, and the Next.js app stores your sightings in IndexedDB on your device. No accounts, no cloud sync.

## Layout

| Path             | What it is                                                     |
| ---------------- | -------------------------------------------------------------- |
| `web/`           | Next.js 16 (App Router) + TS + Tailwind v4 frontend            |
| `birdnet/`       | FastAPI service wrapping `birdnetlib` (BirdNET-Analyzer)       |
| `docker-compose.yml` | Brings up the BirdNET service on `:8000`                   |

## Running it

You need **Node 22+**, **npm**, and **Docker Desktop** (or another Docker engine) running.

```bash
# 1. Start the BirdNET inference service
docker compose up -d birdnet

# 2. Start the web app
cd web
npm install   # only the first time
npm run dev
```

Open <http://localhost:3000> and grant microphone + (optional) location access. To use it from your phone on the same Wi-Fi, browse to `http://<your-mac-ip>:3000`.

## Verifying

- `curl http://localhost:8000/healthz` — should return `{"ok": true, …}`.
- Pipe a test recording through the analyzer:
  ```bash
  curl -F audio=@/path/to/sample.wav \
       -F lat=52.5 -F lon=13.4 \
       http://localhost:8000/identify
  ```
- In the browser, the home tab shows the record button. After a recording you should see a match panel; confirming adds the bird to **Collection** and updates **Profile** stats.

## Optional: reference bird calls

Species pages can show a sample call from [xeno-canto](https://xeno-canto.org/) alongside your own recording. The xeno-canto v3 API requires a free key — get one from your [xeno-canto account page](https://xeno-canto.org/account) and put it in `web/.env.local`:

```bash
XENO_CANTO_KEY=your_key_here
```

Without it the rest of the app works fine; species pages just show your own clips and the Wikipedia summary.

## What's stored where

- All sightings, species, audio blobs, and badge state live in **IndexedDB** in your browser. Clearing site data wipes your collection.
- Wikipedia images/summaries and xeno-canto reference calls are fetched on first sighting of each species and cached in IndexedDB too.

## What's intentionally out of scope (for now)

- Cloud sync, accounts, or multi-device.
- Public deploy.
- Social features, leaderboards, friends.
- Background passive listening.
