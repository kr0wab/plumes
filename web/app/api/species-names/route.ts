import type { NextRequest } from "next/server";

import { isLocale } from "@/i18n/config";
import { getSpeciesNames } from "@/lib/speciesNames";

export const runtime = "nodejs";

const MAX_NAMES = 300;

/**
 * GET /api/species-names?locale=es&sci=Turdus merula,Erithacus rubecula
 * → { names: { "Turdus merula": "Mirlo común", … } } (unknown species omitted).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const locale = params.get("locale");
  if (!isLocale(locale)) {
    return Response.json({ error: "locale must be en, es, fr or de" }, { status: 400 });
  }
  const requested = (params.get("sci") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_NAMES);

  const all = await getSpeciesNames(locale);
  const names: Record<string, string> = {};
  for (const sci of requested) {
    const name = all.get(sci);
    if (name) names[sci] = name;
  }

  return Response.json(
    { names },
    { headers: { "cache-control": "public, max-age=86400, s-maxage=604800" } },
  );
}
