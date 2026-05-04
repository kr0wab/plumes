import { NextResponse } from "next/server";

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
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  if (!speciesCode || !lat || !lon) {
    return NextResponse.json(
      { error: "speciesCode, lat, and lon are required" },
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
    const url = `${EBIRD_BASE}/data/obs/geo/recent/${encodeURIComponent(speciesCode)}?lat=${lat}&lng=${lon}&back=30&detail=full`;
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
