import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const BIRDNET_URL = process.env.BIRDNET_URL ?? "http://localhost:8000";

// Round to 2 decimal places ≈ 1 km grid — matches client-side IndexedDB cache
// key and lets Vercel's CDN collapse nearby requests into one upstream call.
function round2(v: string | null): string | null {
  if (v == null) return null;
  const n = parseFloat(v);
  return isNaN(n) ? null : n.toFixed(2);
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const upstream = new URL(`${BIRDNET_URL.replace(/\/$/, "")}/species-list`);

  const lat = round2(url.searchParams.get("lat"));
  const lon = round2(url.searchParams.get("lon"));
  const week = url.searchParams.get("week");
  const threshold = url.searchParams.get("threshold");

  if (lat) upstream.searchParams.set("lat", lat);
  if (lon) upstream.searchParams.set("lon", lon);
  if (week) upstream.searchParams.set("week", week);
  if (threshold) upstream.searchParams.set("threshold", threshold);

  try {
    const res = await fetch(upstream.toString(), { method: "GET" });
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
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json(
      { error: "Could not reach BirdNET service", detail: message },
      { status: 502 },
    );
  }
}
