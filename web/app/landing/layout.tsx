import type { Metadata } from "next";
import type { ReactNode } from "react";

import { JsonLd } from "@/components/JsonLd";
import { BASE_OPEN_GRAPH, SITE_URL } from "@/lib/site";

const description =
  "plumes is a free bird recognition game in your browser. Record a bird's song, get the species identified with BirdNET, and build your personal atlas of every bird you encounter — with rarity tiers, badges and friends.";

export const metadata: Metadata = {
  title: "plumes — a field guide to the air around you",
  description,
  alternates: { canonical: "/landing" },
  openGraph: { ...BASE_OPEN_GRAPH, url: "/landing", description },
  twitter: { description },
};

export default function LandingLayout({ children }: { children: ReactNode }) {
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
              browserRequirements: "Requires a modern browser with microphone access",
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
