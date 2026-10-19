import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // API routes plus per-user / personal pages that have no value in search.
      disallow: [
        "/api/",
        "/collection",
        "/feed",
        "/friends",
        "/onboarding",
        "/preview",
        "/profile",
        "/ranking",
        "/users/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
