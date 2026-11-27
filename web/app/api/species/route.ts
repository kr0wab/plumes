import type { NextRequest } from "next/server";

import { isLocale } from "@/i18n/config";
import { SITE_URL } from "@/lib/site";
import { getSpeciesName } from "@/lib/speciesNames";

export const runtime = "nodejs";
export const revalidate = 3600;

interface WikipediaSummary {
  title?: string;
  extract?: string;
  thumbnail?: { source: string };
  originalimage?: { source: string };
  content_urls?: { desktop?: { page?: string } };
}

interface XenoCantoRecording {
  id: string;
  file: string;
  type: string;
  q: string; // quality, A is best
}

interface XenoCantoResponse {
  recordings?: XenoCantoRecording[];
}

async function fetchWikipedia(query: string, lang = "en"): Promise<WikipediaSummary | null> {
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      "user-agent": `plumes (${SITE_URL})`,
      accept: "application/json",
    },
  });
  if (!res.ok) return null;
  return (await res.json()) as WikipediaSummary;
}

async function fetchXenoCanto(scientific: string): Promise<string | null> {
  // v3 requires an API key. Skip silently if no key is configured — the user
  // can still hear their own recording on the species page.
  const key = process.env.XENO_CANTO_KEY;
  if (!key) return null;
  const query = `sp:"${scientific}" q:A type:song`;
  const url = `https://xeno-canto.org/api/3/recordings?query=${encodeURIComponent(
    query,
  )}&key=${encodeURIComponent(key)}`;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": `plumes (${SITE_URL})` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as XenoCantoResponse;
    const first = data.recordings?.[0];
    if (!first?.file) return null;
    return first.file.startsWith("//") ? `https:${first.file}` : first.file;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const scientific = params.get("scientific") ?? "";
  const common = params.get("common") ?? scientific;
  if (!scientific) {
    return Response.json({ error: "scientific is required" }, { status: 400 });
  }

  // Optional UI language: Wikipedia text from that edition when it has an
  // article (by scientific name), and the official eBird common name.
  const localeParam = params.get("locale");
  const locale = isLocale(localeParam) ? localeParam : "en";
  const [localWiki, localName] =
    locale === "en"
      ? [null, null]
      : await Promise.all([fetchWikipedia(scientific, locale), getSpeciesName(scientific, locale)]);

  // Try scientific name first (unambiguous), fall back to common name.
  // Common names can be ambiguous (e.g. "Cricket" matches the sport, not the insect).
  const wiki =
    localWiki ||
    (await fetchWikipedia(scientific)) ||
    (common && (await fetchWikipedia(common))) ||
    null;

  const sample = await fetchXenoCanto(scientific);

  return Response.json(
    {
      scientificName: scientific,
      commonName: localName ?? (localWiki ? common : wiki?.title ?? common),
      imageUrl:
        wiki?.originalimage?.source ?? wiki?.thumbnail?.source ?? null,
      imageAttribution: wiki?.content_urls?.desktop?.page ?? null,
      summary: wiki?.extract ?? null,
      sampleCallUrl: sample,
    },
    {
      headers: {
        "cache-control": "public, max-age=3600, s-maxage=86400",
      },
    },
  );
}
