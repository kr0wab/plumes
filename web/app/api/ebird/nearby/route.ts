import { NextResponse } from "next/server";

const EBIRD_BASE = "https://api.ebird.org/v2";

interface EBirdRaw {
  speciesCode: string;
  comName: string;
  sciName: string;
  obsDt: string;
  howMany?: number;
  lat: number;
  lng: number;
  locName: string;
  subId: string;
  exoticCategory?: "N" | "P" | "X";
}

async function fetchThumbnail(sciName: string, comName: string): Promise<string | null> {
  for (const query of [sciName, comName]) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`,
        { headers: { "user-agent": "plumes/0.3 (bird app)", accept: "application/json" } },
      );
      if (!res.ok) continue;
      const data = await res.json();
      const src = data.thumbnail?.source ?? data.originalimage?.source ?? null;
      if (src) return src;
    } catch {
      // ignore
    }
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  if (!lat || !lon) {
    return NextResponse.json({ error: "lat and lon required" }, { status: 400 });
  }

  const key = process.env.EBIRD_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });
  }

  const url = `${EBIRD_BASE}/data/obs/geo/recent/notable?lat=${lat}&lng=${lon}&dist=25&back=7&detail=full&maxResults=50`;

  const res = await fetch(url, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 3600 },
  });

  if (!res.ok) {
    return NextResponse.json({ error: "eBird request failed" }, { status: res.status });
  }

  const raw: EBirdRaw[] = await res.json();

  // Deduplicate: one entry per species, keeping the most recent observation.
  const bySpecies = new Map<string, EBirdRaw>();
  for (const obs of raw) {
    const existing = bySpecies.get(obs.sciName);
    if (!existing || obs.obsDt > existing.obsDt) {
      bySpecies.set(obs.sciName, obs);
    }
  }
  const unique = Array.from(bySpecies.values()).slice(0, 10);

  // Fetch thumbnails in parallel.
  const withImages = await Promise.all(
    unique.map(async (obs) => ({
      ...obs,
      imageUrl: await fetchThumbnail(obs.sciName, obs.comName),
    })),
  );

  return NextResponse.json(withImages, {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
