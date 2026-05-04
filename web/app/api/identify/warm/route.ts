export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BIRDNET_URL = process.env.BIRDNET_URL ?? "http://localhost:8000";

/**
 * Lightweight pre-warm endpoint. The frontend calls this the moment the
 * user taps record so the BirdNET model loads in parallel with the 10 s
 * recording window. Failures are silent — callers should fire-and-forget.
 */
export async function POST() {
  const upstream = `${BIRDNET_URL.replace(/\/$/, "")}/identify/warm`;
  try {
    const res = await fetch(upstream, { method: "POST" });
    return new Response(null, { status: res.status });
  } catch {
    return new Response(null, { status: 502 });
  }
}
