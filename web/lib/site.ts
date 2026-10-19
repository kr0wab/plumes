/** Canonical production origin, used for metadataBase, robots.txt and sitemap. */
export const SITE_URL = "https://plumesapp.vercel.app";

/**
 * Open Graph fields every page should carry. Next.js replaces (not merges)
 * `openGraph` per segment, so pages that set their own spread this in.
 */
export const BASE_OPEN_GRAPH = {
  siteName: "plumes",
  type: "website",
  locale: "en_GB",
} as const;
