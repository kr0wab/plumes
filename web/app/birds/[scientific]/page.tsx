"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { use, useMemo } from "react";

import { db } from "@/lib/db";
import { TIER_STYLES, tierLabel } from "@/lib/rarity";

interface Props {
  params: Promise<{ scientific: string }>;
}

export default function SpeciesDetailPage({ params }: Props) {
  const { scientific } = use(params);
  const scientificName = decodeURIComponent(scientific);

  const species = useLiveQuery(
    () => db().species.get(scientificName),
    [scientificName],
  );

  const sightings = useLiveQuery(
    () =>
      db()
        .sightings.where("scientificName")
        .equals(scientificName)
        .reverse()
        .sortBy("recordedAt"),
    [scientificName],
  );

  const tier = species ? TIER_STYLES[species.rarityTier] : null;

  if (species === undefined || sightings === undefined) {
    return (
      <div className="px-5 max-w-md mx-auto w-full">Loading…</div>
    );
  }

  if (!species) {
    return (
      <div className="px-5 max-w-md mx-auto w-full space-y-4">
        <h1 className="text-2xl font-semibold">Not in your collection yet</h1>
        <p className="text-sm text-foreground/60">
          Catch a {scientificName} to see its details here.
        </p>
        <Link
          href="/collection"
          className="inline-block rounded-full bg-leaf text-white font-medium py-2 px-5"
        >
          Back to collection
        </Link>
      </div>
    );
  }

  return (
    <div className="px-5 max-w-md mx-auto w-full flex-1 flex flex-col gap-5">
      <div className="rounded-3xl overflow-hidden bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10">
        <div className="aspect-square bg-surface-muted relative">
          {species.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={species.imageUrl}
              alt={species.commonName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex items-center justify-center h-full text-6xl text-foreground/40">
              🐦
            </div>
          )}
          {tier && (
            <span
              className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ring-2 ${tier.bg} ${tier.ring} ${tier.text}`}
            >
              ★ {tierLabel(species.rarityTier)}
            </span>
          )}
        </div>
        <div className="p-4 space-y-1">
          <h1 className="text-2xl font-semibold leading-tight">
            {species.commonName}
          </h1>
          <p className="italic text-sm text-foreground/60">
            {species.scientificName}
          </p>
          <p className="text-sm text-foreground/60">
            Caught {species.totalCaught}× · first on{" "}
            {new Date(species.firstCaughtAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      {species.summary && (
        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-2">
          <h2 className="font-semibold">About</h2>
          <p className="text-sm leading-relaxed">{species.summary}</p>
          {species.imageAttribution && (
            <p className="text-xs text-foreground/50">
              <a
                href={species.imageAttribution}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Source: Wikipedia
              </a>
            </p>
          )}
        </section>
      )}

      {species.sampleCallUrl && (
        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-2">
          <h2 className="font-semibold">Reference call</h2>
          <p className="text-xs text-foreground/60">
            From{" "}
            <a
              href="https://xeno-canto.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              xeno-canto
            </a>
          </p>
          <audio src={species.sampleCallUrl} controls className="w-full" />
        </section>
      )}

      <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-3">
        <h2 className="font-semibold">Your recordings ({sightings.length})</h2>
        <ul className="space-y-3">
          {sightings.map((s) => (
            <SightingRow key={s.id} sighting={s} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function SightingRow({ sighting }: { sighting: import("@/lib/db").Sighting }) {
  const url = useMemo(
    () => URL.createObjectURL(sighting.audioBlob),
    [sighting.audioBlob],
  );

  return (
    <li className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="font-medium">
          {new Date(sighting.recordedAt).toLocaleString()}
        </span>
        <span className="font-mono text-foreground/60">
          {(sighting.confidence * 100).toFixed(0)}%
        </span>
      </div>
      <SightingLocation sighting={sighting} />
      <audio src={url} controls className="w-full" />
    </li>
  );
}

function SightingLocation({
  sighting,
}: {
  sighting: import("@/lib/db").Sighting;
}) {
  const place = [sighting.city, sighting.country].filter(Boolean).join(", ");
  if (place) {
    return <p className="text-xs text-foreground/60">📍 {place}</p>;
  }
  if (sighting.lat != null && sighting.lon != null) {
    return (
      <p className="text-xs text-foreground/60 font-mono">
        📍 {sighting.lat.toFixed(3)}, {sighting.lon.toFixed(3)}
      </p>
    );
  }
  return null;
}

