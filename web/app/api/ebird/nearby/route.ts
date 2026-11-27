import { NextResponse } from "next/server";

import { SITE_URL } from "@/lib/site";
import { parseLatLon } from "@/lib/geoParams";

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
        {
          headers: { "user-agent": `plumes (${SITE_URL})`, accept: "application/json" },
          next: { revalidate: 86_400 },
          signal: AbortSignal.timeout(5000),
        },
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
  const coords = parseLatLon(searchParams.get("lat"), searchParams.get("lon"));
  if (!coords) {
    return NextResponse.json({ error: "valid lat and lon required" }, { status: 400 });
  }

  const key = process.env.EBIRD_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });
  }

  const url = new URL(`${EBIRD_BASE}/data/obs/geo/recent/notable`);
  url.searchParams.set("lat", coords.lat.toFixed(2));
  url.searchParams.set("lng", coords.lon.toFixed(2));
  url.searchParams.set("dist", "25");
  url.searchParams.set("back", "7");
  url.searchParams.set("detail", "full");
  url.searchParams.set("maxResults", "50");

  let raw: EBirdRaw[];
  try {
    const res = await fetch(url, {
      headers: { "X-eBirdApiToken": key },
      next: { revalidate: 3600 },
    });
    if (!res.ok) {
      return NextResponse.json({ error: "eBird request failed" }, { status: res.status });
    }
    raw = await res.json();
  } catch {
    return NextResponse.json({ error: "eBird request failed" }, { status: 502 });
  }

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
    headers: { "cache-control": "public, max-age=3600, s-maxage=3600" },
  });
}
