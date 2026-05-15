"use client";

import { useLiveQuery } from "dexie-react-hooks";
import dynamic from "next/dynamic";
import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { db } from "@/lib/db";
import { ChevronLeftIcon, PinIcon, ShareIcon } from "@/components/Icons";
import { TIER_STYLES, tierLabel } from "@/lib/rarity";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { FeedBackdrop } from "@/components/FeedBackdrop";
import type { NearbyHotspot } from "@/app/api/ebird/species-nearby/route";

// Leaflet touches `window` on import — load only on the client and only when
// this page actually mounts so the rest of the app doesn't pay for it.
const SightingsMap = dynamic(
  () => import("@/components/SightingsMap").then((m) => m.SightingsMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 w-full rounded-2xl bg-white/15 animate-pulse" />
    ),
  },
);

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

export function BirdDetailClient({ params }: Props) {
  const { scientific } = use(params);
  const scientificName = decodeURIComponent(scientific);
  const router = useRouter();
  const [nearbyParams, setNearbyParams] = useState<URLSearchParams | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [nearbyHotspots, setNearbyHotspots] = useState<NearbyHotspot[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(true);
  useEffect(() => {
    setNearbyParams(new URLSearchParams(window.location.search));
  }, []);

  const fromNearby = nearbyParams?.get("from") === "nearby";
  const fromAlbum = nearbyParams?.get("from") === "album";
  const fromOutside = fromNearby || fromAlbum;

  const nearbyLocName = nearbyParams?.get("locName") ?? undefined;
  const nearbyObsDt = nearbyParams?.get("obsDt") ?? undefined;
  const nearbyHowMany = nearbyParams?.get("howMany") ?? undefined;
  const nearbyImageUrl = nearbyParams?.get("imageUrl") ?? undefined;
  const nearbyLatRaw = nearbyParams?.get("lat");
  const nearbyLngRaw = nearbyParams?.get("lng");
  const nearbyLat = nearbyLatRaw != null ? Number(nearbyLatRaw) : null;
  const nearbyLng = nearbyLngRaw != null ? Number(nearbyLngRaw) : null;
  const nearbyHasCoords =
    nearbyLat != null &&
    nearbyLng != null &&
    Number.isFinite(nearbyLat) &&
    Number.isFinite(nearbyLng);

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

  const handleDelete = useCallback(async () => {
    await db().sightings.where("scientificName").equals(scientificName).delete();
    await db().species.delete(scientificName);
    router.replace("/collection");
  }, [scientificName, router]);

  // Fetch nearby hotspots for this species (requires geolocation).
  useEffect(() => {
    if (!navigator.geolocation) { setNearbyLoading(false); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(
          `/api/ebird/species-nearby?scientific=${encodeURIComponent(scientificName)}&lat=${lat}&lng=${lng}`
        )
          .then((r) => r.json())
          .then((data) => { if (Array.isArray(data)) setNearbyHotspots(data); })
          .catch(() => {})
          .finally(() => setNearbyLoading(false));
      },
      () => setNearbyLoading(false),
      { maximumAge: 300_000 },
    );
  }, [scientificName]);

  // Fetch enrichment when arriving from outside (nearby / album) and species isn't in the collection.
  const [enrichment, setEnrichment] = useState<Enrichment | null>(null);
  useEffect(() => {
    if (!fromOutside || species !== undefined) return; // undefined = not in DB
    fetch(`/api/species?scientific=${encodeURIComponent(scientificName)}`)
      .then((r) => r.json())
      .then(setEnrichment)
      .catch(() => null);
  }, [fromOutside, species, scientificName]);

  const imageUrl = species?.imageUrl ?? nearbyImageUrl ?? enrichment?.imageUrl ?? null;
  const summary = species?.summary ?? enrichment?.summary ?? null;
  const imageAttribution = species?.imageAttribution ?? enrichment?.imageAttribution ?? null;
  const sampleCallUrl = species?.sampleCallUrl ?? enrichment?.sampleCallUrl ?? null;
  const commonName = species?.commonName ?? enrichment?.commonName ?? scientificName;

  // Rarity: use caught species tier, or fall back to the tier passed via URL (album locked cards).
  const rarityTier = species?.rarityTier ?? (nearbyParams?.get("tier") as import("@/lib/db").RarityTier | null) ?? null;
  const tier = rarityTier ? TIER_STYLES[rarityTier] : null;
  usePageCanvas(fromNearby ? "#BDD7EB" : "#5e9156");

  // null = still loading
  if (species === null || sightings === undefined) {
    return <div className="px-5 max-w-md mx-auto w-full">Loading…</div>;
  }

  // Not in collection and not arriving from outside — dead end.
  if (species === undefined && !fromOutside) {
    return (
      <div className="px-5 max-w-md mx-auto w-full space-y-4">
        <h1 className="text-2xl font-semibold">Not in your collection yet</h1>
        <p className="text-sm text-white/60">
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
    <div className="relative flex-1 overflow-hidden">
      {fromNearby ? <FeedBackdrop /> : (
        <div aria-hidden className="absolute inset-x-0 top-0 z-0 flex justify-center pointer-events-none select-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/backgrounds/golden-pheasant.svg" alt="" className="w-full max-w-md h-auto block" />
        </div>
      )}
      <div className="relative z-10 px-5 max-w-md mx-auto w-full flex-1 flex flex-col gap-5 text-white">
      <div>
        <button
          type="button"
          onClick={() => {
            const from = nearbyParams?.get("from");
            if (from === "nearby") router.push("/feed");
            else if (from === "album") router.push("/collection");
            else router.back();
          }}
          className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white transition-colors py-1 -ml-1"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          Back
        </button>
      </div>
      <div className="rounded-3xl overflow-hidden bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10">
        <div className="aspect-square bg-surface-muted relative">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt={commonName} className="w-full h-full object-cover" />
          ) : (
            <div className="flex items-center justify-center h-full text-6xl text-white/40">
              🐦
            </div>
          )}
          {tier && rarityTier && (
            <span
              className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ring-2 ${tier.bg} ${tier.ring} ${tier.text}`}
            >
              ★ {tierLabel(rarityTier)}
            </span>
          )}
          {species && (
            <button
              type="button"
              onClick={() => {
                if (!navigator.share) return;
                navigator.share({
                  title: `${commonName} — plumes`,
                  text: `I just caught a ${commonName} on plumes 🐦`,
                  url: window.location.href,
                }).catch(() => {});
              }}
              className="absolute top-3 right-3 flex items-center justify-center w-9 h-9 rounded-full bg-black/30 border border-white/30 shadow-lg text-white hover:bg-black/50 transition-colors"
              aria-label="Share"
            >
              <ShareIcon className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="p-4 space-y-1">
          <h1 className="text-2xl font-semibold leading-tight">{commonName}</h1>
          <p className="italic text-sm text-white/60">{scientificName}</p>
          {species ? (
            <p className="text-sm text-white/60">
              Caught {species.totalCaught}× · first on{" "}
              {new Date(species.firstCaughtAt).toLocaleDateString()}
            </p>
          ) : fromAlbum && (
            <p className="text-sm font-medium text-white pt-0.5">
              Not in your collection yet — go find it!
            </p>
          )}
        </div>
      </div>

      {fromNearby && nearbyLocName && nearbyObsDt && (
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
          <h2 className="font-semibold">Recently spotted nearby</h2>
          <p className="text-sm text-white/60 flex items-center gap-1">
            <PinIcon className="w-3.5 h-3.5 shrink-0" />{nearbyLocName}
          </p>
          <p className="text-sm text-white/60">
            🗓 {new Date(nearbyObsDt.replace(" ", "T")).toLocaleDateString(undefined, {
              day: "numeric", month: "long", year: "numeric",
            })}
            {nearbyHowMany ? ` · ${nearbyHowMany} individual${Number(nearbyHowMany) > 1 ? "s" : ""}` : ""}
          </p>
          {nearbyHasCoords && (
            <SightingsMap
              highlight={{
                lat: nearbyLat,
                lon: nearbyLng,
                recordedAt: nearbyObsDt.replace(" ", "T"),
                city: nearbyLocName ?? null,
              }}
            />
          )}
        </section>
      )}

      {summary && (
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-2">
          <h2 className="font-semibold">About</h2>
          <p className="text-sm leading-relaxed">{summary}</p>
          {imageAttribution && (
            <p className="text-xs text-white/50">
              <a href={imageAttribution} target="_blank" rel="noopener noreferrer" className="underline">
                Source: Wikipedia
              </a>
            </p>
          )}
        </section>
      )}

      {(nearbyLoading || nearbyHotspots.length > 0) && (
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
          <div>
            <h2 className="font-semibold">Spotted nearby</h2>
            <p className="text-xs text-white/60">eBird sightings within 50 km · last 30 days</p>
          </div>
          {nearbyLoading ? (
            <div className="h-48 w-full rounded-2xl bg-white/10 flex items-center justify-center">
              <svg className="w-6 h-6 animate-spin text-white/30" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            </div>
          ) : (
            <SightingsMap
              sightings={nearbyHotspots.map((h) => ({
                id: h.locId,
                lat: h.lat,
                lon: h.lng,
                recordedAt: h.lastObsDt,
                city: h.locName,
              }))}
              color="blue"
            />
          )}
        </section>
      )}

      {sampleCallUrl && (
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-2">
          <h2 className="font-semibold">Reference call</h2>
          <p className="text-xs text-white/60">
            From{" "}
            <a href="https://xeno-canto.org/" target="_blank" rel="noopener noreferrer" className="underline">
              xeno-canto
            </a>
          </p>
          <audio src={sampleCallUrl} controls className="w-full" />
        </section>
      )}

      {sightings && sightings.some((s) => s.lat != null && s.lon != null) && (
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
          <h2 className="font-semibold">Where you heard it</h2>
          <SightingsMap sightings={sightings} />
        </section>
      )}

      {sightings && sightings.length > 0 && (
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
          <h2 className="font-semibold">Your recordings ({sightings.length})</h2>
          <ul className="space-y-3">
            {sightings.map((s) => (
              <SightingRow key={s.id} sighting={s} />
            ))}
          </ul>
        </section>
      )}

      {species && (
        <section className="pb-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full text-center text-xs text-white/30 hover:text-red-400 transition-colors py-2"
            >
              Remove from collection
            </button>
          ) : (
            <div className="rounded-2xl border border-red-400/40 bg-red-500/10 p-4 space-y-3 text-center">
              <p className="text-sm font-medium">Delete {commonName} and all its recordings?</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex-1 rounded-full bg-red-500 text-white text-sm font-medium py-2"
                >
                  Yes, delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 rounded-full bg-white/20 text-sm font-medium py-2"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      </div>
    </div>
  );
}

function SightingRow({ sighting }: { sighting: import("@/lib/db").Sighting }) {
  const url = useMemo(
    () => (sighting.audioBlob ? URL.createObjectURL(sighting.audioBlob) : null),
    [sighting.audioBlob],
  );

  return (
    <li className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="font-medium">
          {new Date(sighting.recordedAt).toLocaleString()}
        </span>
        <span className="font-mono text-white/60">
          {(sighting.confidence * 100).toFixed(0)}%
        </span>
      </div>
      <SightingLocation sighting={sighting} />
      {url ? (
        <audio src={url} controls className="w-full" />
      ) : (
        <p className="text-xs text-white/40 italic">Audio not available on this device</p>
      )}
    </li>
  );
}

function SightingLocation({ sighting }: { sighting: import("@/lib/db").Sighting }) {
  const place = [sighting.city, sighting.country].filter(Boolean).join(", ");
  if (place) return <p className="text-xs text-white/60 flex items-center gap-1"><PinIcon className="w-3 h-3 shrink-0" />{place}</p>;
  if (sighting.lat != null && sighting.lon != null) {
    return (
      <p className="text-xs text-white/60 font-mono flex items-center gap-1">
        <PinIcon className="w-3 h-3 shrink-0" />{sighting.lat.toFixed(3)}, {sighting.lon.toFixed(3)}
      </p>
    );
  }
  return null;
}
