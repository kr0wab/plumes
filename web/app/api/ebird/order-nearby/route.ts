import { NextResponse } from "next/server";
import { parseLatLon } from "@/lib/geoParams";

const EBIRD_BASE = "https://api.ebird.org/v2";

interface EBirdObs {
  speciesCode: string;
  comName: string;
  locId: string;
  locName: string;
  lat: number;
  lng: number;
  obsDt: string;
  howMany?: number;
}

interface TaxEntry {
  sciName: string;
  comName: string;
  speciesCode: string;
  order: string;
}

export interface OrderHotspot {
  locId: string;
  locName: string;
  lat: number;
  lng: number;
  count: number;
  lastObsDt: string;
  speciesSeen: string[];
}

/**
 * GET /api/ebird/order-nearby?orders=Anseriformes,Anatidae&lat=&lng=
 *
 * Returns hotspots within 50 km where species belonging to the given
 * eBird orders have been observed in the last 30 days.
 * `orders` is a comma-separated list of eBird order names.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ordersParam = searchParams.get("orders");
  const coords = parseLatLon(searchParams.get("lat"), searchParams.get("lng"));

  if (!ordersParam || !coords) {
    return NextResponse.json({ error: "orders and valid lat/lng required" }, { status: 400 });
  }

  const orders = new Set(ordersParam.split(",").map((s) => s.trim()));
  const key = process.env.EBIRD_API_KEY;
  if (!key) return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });

  // Fetch taxonomy to build a set of speciesCodes for the requested orders
  const taxRes = await fetch(`${EBIRD_BASE}/ref/taxonomy/ebird?fmt=json`, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 86400 },
  });
  if (!taxRes.ok) return NextResponse.json([], { status: 200 });

  const taxonomy: TaxEntry[] = await taxRes.json();
  const validCodes = new Set(taxonomy.filter((t) => orders.has(t.order)).map((t) => t.speciesCode));
  const codeToName = new Map(taxonomy.map((t) => [t.speciesCode, t.comName]));

  // Fetch all recent nearby observations (all species)
  const obsUrl = new URL(`${EBIRD_BASE}/data/obs/geo/recent`);
  obsUrl.searchParams.set("lat", String(coords.lat));
  obsUrl.searchParams.set("lng", String(coords.lon));
  obsUrl.searchParams.set("dist", "50");
  obsUrl.searchParams.set("back", "30");
  const obsRes = await fetch(obsUrl, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 3600 },
  });
  if (!obsRes.ok) return NextResponse.json([]);

  const obs: EBirdObs[] = await obsRes.json();

  // Filter to the requested orders and group by location
  const byLoc = new Map<string, OrderHotspot>();
  for (const o of obs) {
    if (!validCodes.has(o.speciesCode) || !o.locId || o.lat == null || o.lng == null) continue;
    const comName = codeToName.get(o.speciesCode) ?? o.comName;
    const existing = byLoc.get(o.locId);
    if (existing) {
      existing.count += o.howMany ?? 1;
      if (!existing.speciesSeen.includes(comName)) existing.speciesSeen.push(comName);
      if (o.obsDt > existing.lastObsDt) existing.lastObsDt = o.obsDt;
    } else {
      byLoc.set(o.locId, {
        locId: o.locId,
        locName: o.locName,
        lat: o.lat,
        lng: o.lng,
        count: o.howMany ?? 1,
        lastObsDt: o.obsDt,
        speciesSeen: [comName],
      });
    }
  }

  const hotspots = Array.from(byLoc.values()).sort((a, b) => b.count - a.count);
  return NextResponse.json(hotspots, {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
