import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const BIRDNET_URL = process.env.BIRDNET_URL ?? "http://localhost:8000";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const upstream = new URL(`${BIRDNET_URL.replace(/\/$/, "")}/species-list`);
  for (const k of ["lat", "lon", "week", "threshold"]) {
    const v = url.searchParams.get(k);
    if (v != null) upstream.searchParams.set(k, v);
  }
  try {
    const res = await fetch(upstream, { method: "GET" });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        "content-type": res.headers.get("content-type") ?? "application/json",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json(
      { error: "Could not reach BirdNET service", detail: message },
      { status: 502 },
    );
  }
}
