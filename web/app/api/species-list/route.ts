import type { NextRequest } from "next/server";

import { birdnetHeaders, birdnetUnreachable, birdnetUrl } from "@/lib/birdnetUpstream";
import { parseLatLon } from "@/lib/geoParams";

export const runtime = "nodejs";

/** Integer in [min, max], or null. */
function intIn(v: string | null, min: number, max: number): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const coords = parseLatLon(params.get("lat"), params.get("lon"));
  if (!coords) {
    return Response.json({ error: "valid lat and lon required" }, { status: 400 });
  }
  const upstream = birdnetUrl("/species-list");
  // Round to 2 decimal places ≈ 1 km grid — matches the client-side IndexedDB
  // cache key and lets Vercel's CDN collapse nearby requests into one call.
  upstream.searchParams.set("lat", coords.lat.toFixed(2));
  upstream.searchParams.set("lon", coords.lon.toFixed(2));
  const week = intIn(params.get("week"), 1, 48);
  if (week != null) upstream.searchParams.set("week", String(week));
  const threshold = Number(params.get("threshold"));
  if (params.has("threshold") && threshold >= 0 && threshold <= 1) {
    upstream.searchParams.set("threshold", String(threshold));
  }

  try {
    const res = await fetch(upstream, { headers: birdnetHeaders() });
    const text = await res.text();

    const headers: HeadersInit = {
      "content-type": res.headers.get("content-type") ?? "application/json",
    };

    // Cache successful responses on Vercel's CDN for 24 h — species lists
    // for a given location/week are stable and shared across all users.
    if (res.ok) {
      headers["cache-control"] = "public, s-maxage=86400, stale-while-revalidate=86400";
    }

    return new Response(text, { status: res.status, headers });
  } catch (err) {
    return birdnetUnreachable(err);
  }
}
