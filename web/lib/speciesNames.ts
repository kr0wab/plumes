/**
 * Server-side lookup of bird common names in the UI language, from eBird's
 * taxonomy (which ships official names per locale). English names keep coming
 * from BirdNET / the stored sighting, so only es, fr and de are looked up.
 *
 * The species taxonomy is ~3.5 MB — above Next's 2 MB fetch-cache limit — so a
 * compact scientific-name → common-name map is kept in memory per instance.
 * Server-only: it reads EBIRD_API_KEY.
 */
import type { Locale } from "@/i18n/config";

const EBIRD_LOCALE: Partial<Record<Locale, string>> = { es: "es_ES", fr: "fr", de: "de" };
const TTL_MS = 24 * 60 * 60 * 1000;

interface TaxonomyEntry {
  sciName: string;
  comName: string;
}

const cache = new Map<Locale, { names: Map<string, string>; fetchedAt: number }>();
const inFlight = new Map<Locale, Promise<Map<string, string>>>();

async function fetchNames(locale: Locale): Promise<Map<string, string>> {
  const ebirdLocale = EBIRD_LOCALE[locale];
  const key = process.env.EBIRD_API_KEY;
  if (!ebirdLocale || !key) return new Map();

  const res = await fetch(
    `https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=json&cat=species&locale=${ebirdLocale}`,
    { headers: { "X-eBirdApiToken": key }, cache: "no-store" },
  );
  if (!res.ok) throw new Error(`eBird taxonomy ${res.status}`);
  const taxonomy = (await res.json()) as TaxonomyEntry[];
  return new Map(taxonomy.map((t) => [t.sciName, t.comName]));
}

/** Map of scientific name → common name in `locale` (empty for English). */
export async function getSpeciesNames(locale: Locale): Promise<Map<string, string>> {
  if (!EBIRD_LOCALE[locale]) return new Map();
  const hit = cache.get(locale);
  if (hit && Date.now() - hit.fetchedAt < TTL_MS) return hit.names;

  let pending = inFlight.get(locale);
  if (!pending) {
    pending = fetchNames(locale)
      .then((names) => {
        cache.set(locale, { names, fetchedAt: Date.now() });
        return names;
      })
      .catch(() => hit?.names ?? new Map<string, string>()) // keep stale names on failure
      .finally(() => inFlight.delete(locale));
    inFlight.set(locale, pending);
  }
  return pending;
}

/** Common name of one species in `locale`, or null when unknown / English. */
export async function getSpeciesName(scientificName: string, locale: Locale): Promise<string | null> {
  return (await getSpeciesNames(locale)).get(scientificName) ?? null;
}
