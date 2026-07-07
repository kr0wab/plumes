import { NextResponse } from "next/server";
import { parseLatLon } from "@/lib/geoParams";

const EBIRD_BASE = "https://api.ebird.org/v2";

/**
 * GET /api/ebird/exotic?speciesCode=monpar&lat=40.4&lon=-3.7
 *
 * Returns the eBird exotic category (N, P, or X) for a species at the given
 * location, or null if the species has no exotic flag there.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const speciesCode = searchParams.get("speciesCode");
  const coords = parseLatLon(searchParams.get("lat"), searchParams.get("lon"));

  if (!speciesCode || !coords) {
    return NextResponse.json(
      { error: "speciesCode and valid lat/lon are required" },
      { status: 400 },
    );
  }

  const key = process.env.EBIRD_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "eBird API key not configured" },
      { status: 500 },
    );
  }

  try {
    const url = new URL(`${EBIRD_BASE}/data/obs/geo/recent/${encodeURIComponent(speciesCode)}`);
    url.searchParams.set("lat", String(coords.lat));
    url.searchParams.set("lng", String(coords.lon));
    url.searchParams.set("back", "30");
    url.searchParams.set("detail", "full");
    const res = await fetch(url, {
      headers: { "X-eBirdApiToken": key },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { exoticCategory: null },
        { headers: { "cache-control": "public, max-age=3600" } },
      );
    }

    const obs: Array<{ exoticCategory?: string }> = await res.json();
    // Take the first observation that carries an exotic category.
    const exotic = obs.find((o) => o.exoticCategory)?.exoticCategory ?? null;
    return NextResponse.json(
      { exoticCategory: exotic },
      { headers: { "cache-control": "public, max-age=3600" } },
    );
  } catch {
    return NextResponse.json({ exoticCategory: null });
  }
}
