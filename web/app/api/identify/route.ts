import type { NextRequest } from "next/server";

import { birdnetHeaders, birdnetUnreachable, birdnetUrl } from "@/lib/birdnetUpstream";
import { clientIp, createRateLimiter } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel hobby cap; BirdNET can take 10-30 s

/** Same cap as the BirdNET service; a 10 s recording is well under 1 MB. */
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** A birder records every few seconds at most; this only stops scripts. */
const limiter = createRateLimiter(30, 10 * 60 * 1000);

export async function POST(request: NextRequest) {
  if (!limiter.hit(clientIp(request.headers))) {
    return Response.json({ error: "Too many requests" }, { status: 429, headers: { "retry-after": "60" } });
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES) {
    return Response.json({ error: "Recording too large" }, { status: 413 });
  }

  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return Response.json({ error: "Expected a multipart form" }, { status: 400 });
  }
  const audio = body.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return Response.json({ error: "audio is required" }, { status: 400 });
  }
  if (audio.size > MAX_UPLOAD_BYTES) {
    return Response.json({ error: "Recording too large" }, { status: 413 });
  }

  try {
    const res = await fetch(birdnetUrl("/identify"), { method: "POST", body, headers: birdnetHeaders() });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        "content-type": res.headers.get("content-type") ?? "application/json",
      },
    });
  } catch (err) {
    return birdnetUnreachable(err);
  }
}
