import { NextResponse } from "next/server";

const EBIRD_BASE = "https://api.ebird.org/v2";

interface TaxonomyEntry {
  sciName: string;
  comName: string;
  speciesCode: string;
  category: string;
  order: string;
  familyComName: string;
  familySciName: string;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scientific = searchParams.get("scientific");

  if (!scientific) {
    return NextResponse.json({ error: "scientific is required" }, { status: 400 });
  }

  const key = process.env.EBIRD_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "eBird API key not configured" }, { status: 500 });
  }

  const res = await fetch(`${EBIRD_BASE}/ref/taxonomy/ebird?fmt=json`, {
    headers: { "X-eBirdApiToken": key },
    next: { revalidate: 86400 },
  });

  if (!res.ok) {
    return NextResponse.json({ error: "eBird taxonomy fetch failed" }, { status: res.status });
  }

  const taxonomy: TaxonomyEntry[] = await res.json();
  const entry = taxonomy.find((t) => t.sciName === scientific);

  if (!entry) {
    return NextResponse.json({ order: null, familyComName: null });
  }

  return NextResponse.json(
    {
      order: entry.order,
      familyComName: entry.familyComName,
      speciesCode: entry.speciesCode,
    },
    { headers: { "cache-control": "public, max-age=86400" } },
  );
}
