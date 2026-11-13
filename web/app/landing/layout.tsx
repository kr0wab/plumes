import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

import { JsonLd } from "@/components/JsonLd";
import { BASE_OPEN_GRAPH, SITE_URL } from "@/lib/site";
import { HERO_STATUS_COLOR } from "./colors";

// Server-rendered so the status bar matches the hero before any JS runs
// (the root layout's green would otherwise show until hydration).
export const viewport: Viewport = { themeColor: HERO_STATUS_COLOR };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Meta");
  const description = t("landingDescription");
  return {
    title: t("landingTitle"),
    description,
    alternates: { canonical: "/landing" },
    openGraph: { ...BASE_OPEN_GRAPH, locale: t("ogLocale"), url: "/landing", description },
    twitter: { description },
  };
}

export default async function LandingLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("Meta");
  const description = t("landingDescription");
  return (
    <>
      {/* iOS Safari tints its bars from the page background, not theme-color. */}
      <style>{`:root{--page-canvas:${HERO_STATUS_COLOR}}`}</style>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "@id": `${SITE_URL}/#website`,
              name: "plumes",
              url: SITE_URL,
              description,
            },
            {
              "@type": "WebApplication",
              "@id": `${SITE_URL}/#app`,
              name: "plumes",
              url: SITE_URL,
              description,
              applicationCategory: "EducationalApplication",
              operatingSystem: "Any (web browser)",
              browserRequirements: t("browserRequirements"),
              isAccessibleForFree: true,
              offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
              image: `${SITE_URL}/icon-512.png`,
              author: { "@type": "Person", name: "Marc Wabnitz" },
            },
          ],
        }}
      />
      {children}
    </>
  );
}
