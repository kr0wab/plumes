/**
 * Server-side eBird taxonomy, shared by the /api/ebird/* routes.
 *
 * The full taxonomy is ~15 MB of JSON, far above Next's 2 MB fetch-cache
 * limit, so `next: { revalidate }` silently didn't cache it and every request
 * re-downloaded and re-parsed it. Instead a compact copy is kept in memory per
 * server instance for a day, and concurrent first requests share one fetch.
 * Server-only: it reads EBIRD_API_KEY.
 */
const TTL_MS = 24 * 60 * 60 * 1000;

export interface TaxonEntry {
  sciName: string;
  comName: string;
  speciesCode: string;
  order: string;
  familyComName: string;
}

export interface Taxonomy {
  bySciName: Map<string, TaxonEntry>;
  byCode: Map<string, TaxonEntry>;
  entries: TaxonEntry[];
}

let cache: { taxonomy: Taxonomy; fetchedAt: number } | null = null;
let inFlight: Promise<Taxonomy | null> | null = null;

async function fetchTaxonomy(key: string): Promise<Taxonomy> {
  const res = await fetch("https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=json", {
    headers: { "X-eBirdApiToken": key },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`eBird taxonomy ${res.status}`);
  const raw = (await res.json()) as Array<Partial<TaxonEntry>>;
  const entries: TaxonEntry[] = raw
    .filter((t) => t.sciName && t.speciesCode)
    .map((t) => ({
      sciName: t.sciName!,
      comName: t.comName ?? t.sciName!,
      speciesCode: t.speciesCode!,
      order: t.order ?? "",
      familyComName: t.familyComName ?? "",
    }));
  return {
    entries,
    bySciName: new Map(entries.map((e) => [e.sciName, e])),
    byCode: new Map(entries.map((e) => [e.speciesCode, e])),
  };
}

/**
 * The eBird taxonomy, or null when no API key is configured or eBird is
 * unreachable and nothing was cached yet. A stale copy is kept on failure.
 */
export async function getTaxonomy(): Promise<Taxonomy | null> {
  const key = process.env.EBIRD_API_KEY;
  if (!key) return null;
  if (cache && Date.now() - cache.fetchedAt < TTL_MS) return cache.taxonomy;
  if (!inFlight) {
    const stale = cache?.taxonomy ?? null;
    inFlight = fetchTaxonomy(key)
      .then((taxonomy) => {
        cache = { taxonomy, fetchedAt: Date.now() };
        return taxonomy;
      })
      .catch((e) => {
        console.warn("[ebird] taxonomy fetch failed", e);
        return stale;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}
