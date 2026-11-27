import { NextResponse } from "next/server";

import { getTaxonomy } from "@/lib/ebirdTaxonomy";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scientific = searchParams.get("scientific");

  if (!scientific) {
    return NextResponse.json({ error: "scientific is required" }, { status: 400 });
  }
  if (!process.env.EBIRD_API_KEY) {
    return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });
  }

  const taxonomy = await getTaxonomy();
  if (!taxonomy) {
    return NextResponse.json({ error: "eBird taxonomy fetch failed" }, { status: 502 });
  }

  const entry = taxonomy.bySciName.get(scientific);
  if (!entry) {
    return NextResponse.json({ order: null, familyComName: null });
  }

  return NextResponse.json(
    {
      order: entry.order,
      familyComName: entry.familyComName,
      speciesCode: entry.speciesCode,
    },
    { headers: { "cache-control": "public, max-age=86400, s-maxage=86400" } },
  );
}
