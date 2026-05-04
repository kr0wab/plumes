"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";

import { db } from "@/lib/db";
import { PinIcon } from "@/components/Icons";
import { TIER_STYLES, tierLabel } from "@/lib/rarity";

interface Props {
  params: Promise<{ scientific: string }>;
}

interface Enrichment {
  commonName: string;
  imageUrl: string | null;
  imageAttribution: string | null;
  summary: string | null;
  sampleCallUrl: string | null;
}

export default function SpeciesDetailPage({ params }: Props) {
  const { scientific } = use(params);
  const scientificName = decodeURIComponent(scientific);
  const [nearbyParams, setNearbyParams] = useState<URLSearchParams | null>(null);
  useEffect(() => {
    setNearbyParams(new URLSearchParams(window.location.search));
  }, []);

  const fromNearby = nearbyParams?.get("from") === "nearby";
  const nearbyLocName = nearbyParams?.get("locName") ?? undefined;
  const nearbyObsDt = nearbyParams?.get("obsDt") ?? undefined;
  const nearbyHowMany = nearbyParams?.get("howMany") ?? undefined;
  const nearbyImageUrl = nearbyParams?.get("imageUrl") ?? undefined;

  // null = still loading, undefined = not in DB, Species = found
  const species = useLiveQuery(
    () => db().species.get(scientificName),
    [scientificName],
    null,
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

  // Fetch enrichment when arriving from nearby and species isn't in the collection.
  const [enrichment, setEnrichment] = useState<Enrichment | null>(null);
  useEffect(() => {
    if (!fromNearby || species !== undefined) return; // undefined = not in DB
    fetch(`/api/species?scientific=${encodeURIComponent(scientificName)}`)
      .then((r) => r.json())
      .then(setEnrichment)
      .catch(() => null);
  }, [fromNearby, species, scientificName]);

  const imageUrl = species?.imageUrl ?? nearbyImageUrl ?? enrichment?.imageUrl ?? null;
  const summary = species?.summary ?? enrichment?.summary ?? null;
  const imageAttribution = species?.imageAttribution ?? enrichment?.imageAttribution ?? null;
  const sampleCallUrl = species?.sampleCallUrl ?? enrichment?.sampleCallUrl ?? null;
  const commonName = species?.commonName ?? enrichment?.commonName ?? scientificName;
  const tier = species ? TIER_STYLES[species.rarityTier] : null;

  // null = still loading
  if (species === null || sightings === undefined) {
    return <div className="px-5 max-w-md mx-auto w-full">Loading…</div>;
  }

  // Not in collection and not from nearby — dead end.
  if (species === undefined && !fromNearby) {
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
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt={commonName} className="w-full h-full object-cover" />
          ) : (
            <div className="flex items-center justify-center h-full text-6xl text-foreground/40">
              🐦
            </div>
          )}
          {tier && species && (
            <span
              className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ring-2 ${tier.bg} ${tier.ring} ${tier.text}`}
            >
              ★ {tierLabel(species.rarityTier)}
            </span>
          )}
        </div>
        <div className="p-4 space-y-1">
          <h1 className="text-2xl font-semibold leading-tight">{commonName}</h1>
          <p className="italic text-sm text-foreground/60">{scientificName}</p>
          {species && (
            <p className="text-sm text-foreground/60">
              Caught {species.totalCaught}× · first on{" "}
              {new Date(species.firstCaughtAt).toLocaleDateString()}
            </p>
          )}
        </div>
      </div>

      {fromNearby && nearbyLocName && nearbyObsDt && (
        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-1">
          <h2 className="font-semibold">Recently spotted nearby</h2>
          <p className="text-sm text-foreground/60 flex items-center gap-1">
            <PinIcon className="w-3.5 h-3.5 shrink-0" />{nearbyLocName}
          </p>
          <p className="text-sm text-foreground/60">
            🗓 {new Date(nearbyObsDt.replace(" ", "T")).toLocaleDateString(undefined, {
              day: "numeric", month: "long", year: "numeric",
            })}
            {nearbyHowMany ? ` · ${nearbyHowMany} individual${Number(nearbyHowMany) > 1 ? "s" : ""}` : ""}
          </p>
        </section>
      )}

      {summary && (
        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-2">
          <h2 className="font-semibold">About</h2>
          <p className="text-sm leading-relaxed">{summary}</p>
          {imageAttribution && (
            <p className="text-xs text-foreground/50">
              <a href={imageAttribution} target="_blank" rel="noopener noreferrer" className="underline">
                Source: Wikipedia
              </a>
            </p>
          )}
        </section>
      )}

      {sampleCallUrl && (
        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-2">
          <h2 className="font-semibold">Reference call</h2>
          <p className="text-xs text-foreground/60">
            From{" "}
            <a href="https://xeno-canto.org/" target="_blank" rel="noopener noreferrer" className="underline">
              xeno-canto
            </a>
          </p>
          <audio src={sampleCallUrl} controls className="w-full" />
        </section>
      )}

      {sightings && sightings.length > 0 && (
        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-3">
          <h2 className="font-semibold">Your recordings ({sightings.length})</h2>
          <ul className="space-y-3">
            {sightings.map((s) => (
              <SightingRow key={s.id} sighting={s} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SightingRow({ sighting }: { sighting: import("@/lib/db").Sighting }) {
  const url = useMemo(() => URL.createObjectURL(sighting.audioBlob), [sighting.audioBlob]);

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

function SightingLocation({ sighting }: { sighting: import("@/lib/db").Sighting }) {
  const place = [sighting.city, sighting.country].filter(Boolean).join(", ");
  if (place) return <p className="text-xs text-foreground/60 flex items-center gap-1"><PinIcon className="w-3 h-3 shrink-0" />{place}</p>;
  if (sighting.lat != null && sighting.lon != null) {
    return (
      <p className="text-xs text-foreground/60 font-mono flex items-center gap-1">
        <PinIcon className="w-3 h-3 shrink-0" />{sighting.lat.toFixed(3)}, {sighting.lon.toFixed(3)}
      </p>
    );
  }
  return null;
}
