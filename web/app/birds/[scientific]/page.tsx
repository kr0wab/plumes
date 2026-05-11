import type { Metadata } from "next";
import { BirdDetailClient } from "./BirdDetailClient";

interface Props {
  params: Promise<{ scientific: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { scientific } = await params;
  const scientificName = decodeURIComponent(scientific);

  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(scientificName)}`,
      { next: { revalidate: 86_400 } },
    );
    if (res.ok) {
      const data = await res.json();
      const title: string = data.displaytitle ?? scientificName;
      const description: string = data.extract
        ? data.extract.slice(0, 200).trimEnd() + (data.extract.length > 200 ? "…" : "")
        : `Spot a ${scientificName} on plumes 🐦`;
      const imageUrl: string | null = data.thumbnail?.source ?? null;

      return {
        title: `${title} — plumes`,
        description,
        openGraph: {
          title: `${title} — plumes`,
          description,
          ...(imageUrl ? { images: [{ url: imageUrl, width: 640, height: 640 }] } : {}),
        },
        twitter: {
          card: imageUrl ? "summary_large_image" : "summary",
          title: `${title} — plumes`,
          description,
          ...(imageUrl ? { images: [imageUrl] } : {}),
        },
      };
    }
  } catch {
    // Wikipedia unreachable — fall back to generic metadata
  }

  return {
    title: `${scientificName} — plumes`,
    description: `Spot a ${scientificName} on plumes 🐦`,
  };
}

export default function Page({ params }: Props) {
  return <BirdDetailClient params={params} />;
}
