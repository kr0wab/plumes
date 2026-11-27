/**
 * Server-only helpers for calling the BirdNET service on Cloud Run.
 *
 * When BIRDNET_SHARED_SECRET is set (on Vercel and on Cloud Run), every call
 * carries it so the service can refuse requests that didn't come through this
 * app. Without it, calls go out unauthenticated, as before.
 */
const BIRDNET_URL = (process.env.BIRDNET_URL ?? "http://localhost:8000").replace(/\/$/, "");

export function birdnetUrl(path: string): URL {
  return new URL(`${BIRDNET_URL}${path}`);
}

export function birdnetHeaders(): HeadersInit {
  const secret = process.env.BIRDNET_SHARED_SECRET;
  return secret ? { "x-plumes-key": secret } : {};
}

/** Generic 502 for an unreachable service; the cause is logged, not returned. */
export function birdnetUnreachable(err: unknown): Response {
  console.error("[birdnet] upstream unreachable", err);
  return Response.json({ error: "Could not reach BirdNET service" }, { status: 502 });
}
