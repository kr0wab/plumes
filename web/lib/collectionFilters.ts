/**
 * Collection filters as a URL query, so the filtered list can be restored:
 * the collection page mirrors its filters into its own URL, and a bird page's
 * Back link returns to the last filtered list seen in this tab.
 */
const KEY = "plumes-collection-query";

export function collectionFilterQuery(f: {
  rarity: string | null;
  order: string | null;
  caughtOnly: boolean;
}): string {
  const p = new URLSearchParams();
  if (f.rarity) p.set("rarity", f.rarity);
  if (f.order) p.set("order", f.order);
  if (f.caughtOnly) p.set("caught", "1");
  const q = p.toString();
  return q ? `?${q}` : "";
}

export function rememberCollectionQuery(query: string): void {
  try {
    sessionStorage.setItem(KEY, query);
  } catch {
    // Storage blocked — Back just returns to the unfiltered list.
  }
}

/** The query of the last collection list viewed in this tab ("" if none). */
export function rememberedCollectionQuery(): string {
  try {
    const q = sessionStorage.getItem(KEY) ?? "";
    return q.startsWith("?") ? q : "";
  } catch {
    return "";
  }
}
