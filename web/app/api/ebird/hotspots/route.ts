import { NextResponse } from "next/server";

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
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  if (!lat || !lon) {
    return NextResponse.json({ error: "lat and lon required" }, { status: 400 });
  }

  const key = process.env.EBIRD_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });
  }

  const url = `${EBIRD_BASE}/ref/hotspot/geo?lat=${lat}&lng=${lon}&dist=50&fmt=json`;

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
