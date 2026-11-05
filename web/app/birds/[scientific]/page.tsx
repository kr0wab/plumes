import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { JsonLd } from "@/components/JsonLd";
import { BASE_OPEN_GRAPH, SITE_URL } from "@/lib/site";
import { getBirdSummary } from "@/lib/wikipedia";
import { BirdDetailClient } from "./BirdDetailClient";

interface Props {
  params: Promise<{ scientific: string }>;
}

function birdPath(scientificName: string): string {
  return `/birds/${encodeURIComponent(scientificName)}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { scientific } = await params;
  const scientificName = decodeURIComponent(scientific);
  // Canonical drops the in-app `?from=…&tier=…` params so every variant
  // consolidates onto one URL.
  const alternates = { canonical: birdPath(scientificName) };

  const bird = await getBirdSummary(scientificName, await getLocale());
  const t = await getTranslations("Bird");
  if (bird) {
    const title = `${bird.commonName} (${scientificName}) — plumes`;
    const description = bird.summary
      ? bird.summary.slice(0, 200).trimEnd() + (bird.summary.length > 200 ? "…" : "")
      : t("metaDescription", { name: bird.commonName });
    const imageUrl = bird.imageUrl;

    return {
      title,
      description,
      alternates,
      openGraph: {
        ...BASE_OPEN_GRAPH,
        title,
        description,
        url: birdPath(scientificName),
        ...(imageUrl ? { images: [{ url: imageUrl }] } : {}),
      },
      twitter: {
        card: imageUrl ? "summary_large_image" : "summary",
        title,
        description,
        ...(imageUrl ? { images: [imageUrl] } : {}),
      },
    };
  }

  return {
    title: `${scientificName} — plumes`,
    description: t("metaDescription", { name: scientificName }),
    alternates,
  };
}

export default async function Page({ params }: Props) {
  const { scientific } = await params;
  const scientificName = decodeURIComponent(scientific);
  const bird = await getBirdSummary(scientificName, await getLocale());
  const url = `${SITE_URL}${birdPath(scientificName)}`;

  const sameAs = [
    bird?.pageUrl,
    bird?.wikidataId ? `https://www.wikidata.org/wiki/${bird.wikidataId}` : null,
  ].filter(Boolean);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          "@id": url,
          url,
          name: bird ? `${bird.commonName} (${scientificName})` : scientificName,
          ...(bird?.summary ? { description: bird.summary } : {}),
          ...(bird?.imageUrl ? { primaryImageOfPage: bird.imageUrl } : {}),
          isPartOf: { "@type": "WebSite", name: "plumes", url: SITE_URL },
          about: {
            "@type": "Taxon",
            name: scientificName,
            taxonRank: "species",
            ...(bird ? { alternateName: bird.commonName } : {}),
            ...(bird?.description ? { description: bird.description } : {}),
            ...(bird?.imageUrl ? { image: bird.imageUrl } : {}),
            ...(sameAs.length ? { sameAs } : {}),
          },
        }}
      />
      <BirdDetailClient
        params={params}
        initial={
          bird
            ? {
                commonName: bird.commonName,
                imageUrl: bird.imageUrl,
                imageAttribution: bird.pageUrl,
                summary: bird.summary,
                lang: bird.lang,
              }
            : null
        }
      />
    </>
  );
}
