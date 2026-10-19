/**
 * Server-side Wikipedia summary lookup for species pages. Used by the bird
 * page to render real content (and metadata / JSON-LD) in the initial HTML,
 * so crawlers and AI engines see more than a "Loading…" placeholder.
 */

export interface BirdSummary {
  commonName: string;
  /** One-line Wikidata description, e.g. "Thrush native to Europe…". */
  description: string | null;
  summary: string | null;
  imageUrl: string | null;
  /** Desktop Wikipedia article URL; doubles as image attribution link. */
  pageUrl: string | null;
  wikidataId: string | null;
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

export async function getBirdSummary(scientificName: string): Promise<BirdSummary | null> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(scientificName)}`,
      {
        headers: { "user-agent": "plumes (https://plumesapp.vercel.app)", accept: "application/json" },
        next: { revalidate: 86_400 },
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as WikipediaSummary;
    // `displaytitle` is HTML (e.g. <span class="mw-page-title-main">…</span>);
    // prefer the plain normalized title and strip markup as a fallback.
    const commonName =
      data.titles?.normalized ??
      (data.displaytitle ? stripHtml(data.displaytitle) : null) ??
      data.title ??
      scientificName;
    return {
      commonName,
      description: data.description ?? null,
      summary: data.extract ?? null,
      imageUrl: data.originalimage?.source ?? data.thumbnail?.source ?? null,
      pageUrl: data.content_urls?.desktop?.page ?? null,
      wikidataId: data.wikibase_item ?? null,
    };
  } catch {
    // Wikipedia unreachable — callers fall back to generic content
    return null;
  }
}
