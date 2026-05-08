import { NextResponse } from "next/server";

const EBIRD_BASE = "https://api.ebird.org/v2";

/**
 * GET /api/ebird/order-map
 *
 * Returns a compact { [sciName]: order } map for the entire eBird taxonomy.
 * Cached for 24 h server-side and 24 h in the browser.
 */
export async function GET() {
  const key = process.env.EBIRD_API_KEY;
  if (!key) return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });

  const res = await fetch(`${EBIRD_BASE}/ref/taxonomy/ebird?fmt=json`, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 86400 },
  });

  if (!res.ok) return NextResponse.json({}, { status: res.status });

  const taxonomy: Array<{ sciName: string; order: string }> = await res.json();

  const map: Record<string, string> = {};
  for (const t of taxonomy) {
    if (t.sciName && t.order) map[t.sciName] = t.order;
  }

  return NextResponse.json(map, {
    headers: { "cache-control": "public, max-age=86400" },
  });
}
