import { NextResponse } from "next/server";

const EBIRD_BASE = "https://api.ebird.org/v2";

interface EBirdObs {
  speciesCode: string;
  locId: string;
  locName: string;
  lat: number;
  lng: number;
  obsDt: string;
  howMany?: number;
}

interface TaxEntry {
  sciName: string;
  speciesCode: string;
}

export interface NearbyHotspot {
  locId: string;
  locName: string;
  lat: number;
  lng: number;
  count: number;
  lastObsDt: string;
}

/**
 * GET /api/ebird/species-nearby?scientific=&lat=&lng=
 *
 * Returns hotspots within 50 km where a given species has been observed
 * in the last 30 days, grouped and sorted by observation count.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scientific = searchParams.get("scientific");
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");

  if (!scientific || !lat || !lng) {
    return NextResponse.json({ error: "scientific, lat and lng required" }, { status: 400 });
  }

  const key = process.env.EBIRD_API_KEY;
  if (!key) return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });

  // Resolve scientific name → speciesCode via taxonomy (cached daily)
  const taxRes = await fetch(`${EBIRD_BASE}/ref/taxonomy/ebird?fmt=json`, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 86400 },
  });
  if (!taxRes.ok) return NextResponse.json([], { status: 200 });

  const taxonomy: TaxEntry[] = await taxRes.json();
  const entry = taxonomy.find((t) => t.sciName === scientific);
  if (!entry) return NextResponse.json([]);

  // Fetch recent nearby observations for this species
  const obsUrl = `${EBIRD_BASE}/data/obs/geo/recent/${entry.speciesCode}?lat=${lat}&lng=${lng}&dist=50&back=30`;
  const obsRes = await fetch(obsUrl, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 3600 },
  });
  if (!obsRes.ok) return NextResponse.json([]);

  const obs: EBirdObs[] = await obsRes.json();

  // Group by location
  const byLoc = new Map<string, NearbyHotspot>();
  for (const o of obs) {
    if (!o.locId || o.lat == null || o.lng == null) continue;
    const existing = byLoc.get(o.locId);
    if (existing) {
      existing.count += o.howMany ?? 1;
      if (o.obsDt > existing.lastObsDt) existing.lastObsDt = o.obsDt;
    } else {
      byLoc.set(o.locId, {
        locId: o.locId,
        locName: o.locName,
        lat: o.lat,
        lng: o.lng,
        count: o.howMany ?? 1,
        lastObsDt: o.obsDt,
      });
    }
  }

  const hotspots = Array.from(byLoc.values()).sort((a, b) => b.count - a.count);
  return NextResponse.json(hotspots, {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
