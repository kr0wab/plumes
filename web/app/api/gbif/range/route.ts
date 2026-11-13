import { NextResponse } from "next/server";
import { parseLatLon } from "@/lib/geoParams";

/**
 * GET /api/gbif/range?scientific=Sula%20nebouxii&lat=40.4&lon=-3.7&km=1500
 *
 * Counts GBIF occurrence records of the species within `km` of the point
 * (default 1500, max 5000) for the previous and current calendar year, so old
 * or historical records don't count as "occurs here". A species with almost no
 * recent records that close is far outside its natural range. Returns { records: number | null } — null when GBIF
 * can't be reached, so callers don't mistake "unavailable" for "no records".
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scientific = searchParams.get("scientific");
  const coords = parseLatLon(searchParams.get("lat"), searchParams.get("lon"));
  const km = Math.min(Math.max(Number(searchParams.get("km")) || 1500, 1), 5000);

  if (!scientific || !coords) {
    return NextResponse.json(
      { error: "scientific and valid lat/lon are required" },
      { status: 400 },
    );
  }

  try {
    const url = new URL("https://api.gbif.org/v1/occurrence/search");
    url.searchParams.set("scientificName", scientific);
    url.searchParams.set("geoDistance", `${coords.lat},${coords.lon},${km}km`);
    url.searchParams.set("limit", "0");
    const year = new Date().getFullYear();
    url.searchParams.set("year", `${year - 1},${year}`);
    // GBIF can be slow on big areas: give up after 8 s (null = "not checked").
    const res = await fetch(url, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return NextResponse.json({ records: null });
    const data = (await res.json()) as { count?: number };
    return NextResponse.json(
      { records: typeof data.count === "number" ? data.count : null },
      { headers: { "cache-control": "public, max-age=86400" } },
    );
  } catch {
    return NextResponse.json({ records: null });
  }
}
