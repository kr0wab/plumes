import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

import { JsonLd } from "@/components/JsonLd";
import { BASE_OPEN_GRAPH, SITE_URL } from "@/lib/site";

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
