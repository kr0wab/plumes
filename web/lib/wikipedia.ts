/**
 * Server-side Wikipedia summary lookup for species pages. Used by the bird
 * page to render real content (and metadata / JSON-LD) in the initial HTML,
 * so crawlers and AI engines see more than a "Loading…" placeholder.
 */
import type { Locale } from "@/i18n/config";
import { getSpeciesName } from "@/lib/speciesNames";

export interface BirdSummary {
  commonName: string;
  /** One-line Wikidata description, e.g. "Thrush native to Europe…". */
  description: string | null;
  summary: string | null;
  imageUrl: string | null;
  /** Desktop Wikipedia article URL; doubles as image attribution link. */
  pageUrl: string | null;
  wikidataId: string | null;
  /** Language of `summary` — "en" when the localized Wikipedia had no article. */
  lang: Locale;
}

interface WikipediaSummary {
  title?: string;
  titles?: { normalized?: string; display?: string };
  displaytitle?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source: string };
  originalimage?: { source: string };
  content_urls?: { desktop?: { page?: string } };
  wikibase_item?: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

async function fetchSummary(lang: string, scientificName: string): Promise<WikipediaSummary | null> {
  try {
    const res = await fetch(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(scientificName)}`,
      {
        headers: { "user-agent": "plumes (https://plumesapp.vercel.app)", accept: "application/json" },
        next: { revalidate: 86_400 },
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as WikipediaSummary & { type?: string };
    // Disambiguation pages aren't about the bird.
    return data.type === "disambiguation" ? null : data;
  } catch {
    // Wikipedia unreachable — callers fall back to generic content
    return null;
  }
}

/**
 * Wikipedia summary for a species, in `locale` when that Wikipedia has an
 * article (falling back to English). For non-English locales the common name comes from
 * eBird's official names, since those Wikipedias often title bird articles
 * by scientific name.
 */
export async function getBirdSummary(
  scientificName: string,
  locale: Locale = "en",
): Promise<BirdSummary | null> {
  const [localized, localName] =
    locale === "en"
      ? [null, null]
      : await Promise.all([fetchSummary(locale, scientificName), getSpeciesName(scientificName, locale)]);
  const data = localized ?? (await fetchSummary("en", scientificName));
  if (!data) return null;

  // `displaytitle` is HTML (e.g. <span class="mw-page-title-main">…</span>);
  // prefer the plain normalized title and strip markup as a fallback.
  const title =
    data.titles?.normalized ??
    (data.displaytitle ? stripHtml(data.displaytitle) : null) ??
    data.title ??
    scientificName;
  return {
    commonName: localName ?? title,
    description: data.description ?? null,
    summary: data.extract ?? null,
    imageUrl: data.originalimage?.source ?? data.thumbnail?.source ?? null,
    pageUrl: data.content_urls?.desktop?.page ?? null,
    wikidataId: data.wikibase_item ?? null,
    lang: localized ? locale : "en",
  };
}
