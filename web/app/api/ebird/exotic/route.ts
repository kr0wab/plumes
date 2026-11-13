import { NextResponse } from "next/server";
import { parseLatLon } from "@/lib/geoParams";

const EBIRD_BASE = "https://api.ebird.org/v2";

/**
 * GET /api/ebird/exotic?speciesCode=monpar&lat=40.4&lon=-3.7
 *
 * Looks at eBird reports of the species within 25 km over the last 30 days and
 * returns:
 *   - exoticCategory: N, P or X when a MAJORITY of those reports carry that tag
 *     (a single tagged report no longer flags the whole species), else null.
 *   - reports: number of nearby reports (0 = nobody reported it), or null when
 *     eBird could not be queried (so callers don't mistake "unknown" for "absent").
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
    url.searchParams.set("dist", "25");
    url.searchParams.set("detail", "full");
    const res = await fetch(url, {
      headers: { "X-eBirdApiToken": key },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json({ exoticCategory: null, reports: null });
    }

    const obs: Array<{ exoticCategory?: string }> = await res.json();
    const counts: Record<string, number> = {};
    for (const o of obs) {
      if (o.exoticCategory) counts[o.exoticCategory] = (counts[o.exoticCategory] ?? 0) + 1;
    }
    const tagged = Object.values(counts).reduce((a, b) => a + b, 0);
    let exotic: string | null = null;
    if (tagged * 2 > obs.length) {
      exotic = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    }
    return NextResponse.json(
      { exoticCategory: exotic, reports: obs.length },
      { headers: { "cache-control": "public, max-age=3600" } },
    );
  } catch {
    return NextResponse.json({ exoticCategory: null, reports: null });
  }
}
