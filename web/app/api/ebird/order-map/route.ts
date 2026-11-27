import { NextResponse } from "next/server";

import { getTaxonomy } from "@/lib/ebirdTaxonomy";

/**
 * GET /api/ebird/order-map
 *
 * Returns a compact { [sciName]: order } map for the entire eBird taxonomy.
 * Cached for 24 h in memory, on the CDN and in the browser.
 */
export async function GET() {
  if (!process.env.EBIRD_API_KEY) {
    return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });
  }
  const taxonomy = await getTaxonomy();
  if (!taxonomy) return NextResponse.json({}, { status: 502 });

  const map: Record<string, string> = {};
  for (const t of taxonomy.entries) {
    if (t.order) map[t.sciName] = t.order;
  }

  return NextResponse.json(map, {
    headers: { "cache-control": "public, max-age=86400, s-maxage=86400" },
  });
}
