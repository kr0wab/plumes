import { NextResponse } from "next/server";
import { parseLatLon } from "@/lib/geoParams";

const EBIRD_BASE = "https://api.ebird.org/v2";

export interface Hotspot {
  locId: string;
  locName: string;
  lat: number;
  lng: number;
  numSpeciesAllTime: number;
  latestObsDt?: string;
  subnational1Code?: string;
}

/**
 * GET /api/ebird/hotspots?lat=&lon=
 *
 * Returns the top 30 nearby eBird hotspots sorted by all-time species count,
 * within a 50 km radius. These are the "Species Leaders" for the user's area.
 */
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

  const url = new URL(`${EBIRD_BASE}/ref/hotspot/geo`);
  url.searchParams.set("lat", String(coords.lat));
  url.searchParams.set("lng", String(coords.lon));
  url.searchParams.set("dist", "50");
  url.searchParams.set("fmt", "json");

  try {
    const res = await fetch(url, {
      headers: { "X-eBirdApiToken": key },
      next: { revalidate: 86400 }, // hotspot data changes rarely
    });

    if (!res.ok) {
      return NextResponse.json({ error: "eBird request failed" }, { status: res.status });
    }

    const hotspots: Hotspot[] = await res.json();

    // Sort by species count descending and return top 30.
    const top30 = hotspots
      .filter((h) => h.numSpeciesAllTime > 0)
      .sort((a, b) => b.numSpeciesAllTime - a.numSpeciesAllTime)
      .slice(0, 50);

    return NextResponse.json(top30, {
      headers: { "cache-control": "public, max-age=86400" },
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch hotspots" }, { status: 502 });
  }
}
