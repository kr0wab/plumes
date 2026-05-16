import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel hobby cap; BirdNET can take 10-30 s

const BIRDNET_URL = process.env.BIRDNET_URL ?? "http://localhost:8000";

export async function POST(request: NextRequest) {
  const upstream = `${BIRDNET_URL.replace(/\/$/, "")}/identify`;
  try {
    const body = await request.formData();
    const res = await fetch(upstream, { method: "POST", body });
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
