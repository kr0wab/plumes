"use client";

import { useLiveQuery } from "dexie-react-hooks";
import dynamic from "next/dynamic";
import { use, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { noopSubscribe } from "@/lib/clientValue";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { db } from "@/lib/db";
import { ChevronLeftIcon, PinIcon, ShareIcon } from "@/components/Icons";
import { rememberedCollectionQuery } from "@/lib/collectionFilters";
import { TIER_STYLES } from "@/lib/rarity";
import { useTierLabel } from "@/lib/i18nText";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { FeedBackdrop } from "@/components/FeedBackdrop";
import type { NearbyHotspot } from "@/app/api/ebird/species-nearby/route";
import { glassCard } from "@/lib/ui";
import { useSpeciesName } from "@/lib/useSpeciesName";
import { BirdPhoto } from "@/components/BirdPhoto";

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

/** Wikipedia data fetched on the server so the first HTML has real content. */
export interface InitialBird {
  commonName: string;
  imageUrl: string | null;
  imageAttribution: string | null;
  summary: string | null;
  /** Language of `summary`/`commonName`: the UI language, or "en" as fallback. */
  lang: string;
}

interface Props {
  params: Promise<{ scientific: string }>;
  initial: InitialBird | null;
}

interface Enrichment {
  commonName: string;
  imageUrl: string | null;
  imageAttribution: string | null;
  summary: string | null;
  sampleCallUrl: string | null;
}

export function BirdDetailClient({ params, initial }: Props) {
  const { scientific } = use(params);
  const scientificName = decodeURIComponent(scientific);
  const router = useRouter();
  const t = useTranslations("Bird");
  const locale = useLocale();
  const speciesName = useSpeciesName();
  const format = useFormatter();
  const tierLabel = useTierLabel();
  // Query string, read on the client only (null on the server and during hydration).
  const search = useSyncExternalStore(noopSubscribe, () => window.location.search, () => null);
  const nearbyParams = useMemo(() => (search == null ? null : new URLSearchParams(search)), [search]);
  const canLocate = useSyncExternalStore(noopSubscribe, () => "geolocation" in navigator, () => true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [nearbyHotspots, setNearbyHotspots] = useState<NearbyHotspot[]>([]);
  const [nearbyDone, setNearbyDone] = useState(false);
  const nearbyLoading = canLocate && !nearbyDone;

  const fromNearby = nearbyParams?.get("from") === "nearby";
  const fromAlbum = nearbyParams?.get("from") === "album";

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
    if (!canLocate) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(
          `/api/ebird/species-nearby?scientific=${encodeURIComponent(scientificName)}&lat=${lat}&lng=${lng}`
        )
          .then((r) => r.json())
          .then((data) => { if (Array.isArray(data)) setNearbyHotspots(data); })
          .catch(() => {})
          .finally(() => setNearbyDone(true));
      },
      () => setNearbyDone(true),
      { maximumAge: 300_000 },
    );
  }, [scientificName, canLocate]);

  // Fetch enrichment whenever the species isn't in local DB — covers visitors
  // arriving from a shared link (no `?from=…`) as well as the nearby/album
  // flows. `undefined` = loaded-but-not-found; `null` = still loading.
  const needsEnrichment = species === undefined; // loaded, and not in the local DB
  const enrichmentKey = `${scientificName}|${locale}`;
  const [fetchedEnrichment, setFetchedEnrichment] = useState<{ key: string; data: Enrichment | undefined } | null>(null);
  const enrichment: Enrichment | null | undefined = !needsEnrichment
    ? undefined
    : fetchedEnrichment?.key === enrichmentKey
      ? fetchedEnrichment.data
      : null;
  useEffect(() => {
    if (!needsEnrichment) return;
    const key = `${scientificName}|${locale}`;
    fetch(`/api/species?scientific=${encodeURIComponent(scientificName)}&locale=${locale}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setFetchedEnrichment({ key, data: data ?? undefined }))
      .catch(() => setFetchedEnrichment({ key, data: undefined }));
  }, [needsEnrichment, scientificName, locale]);

  const imageUrl = species?.imageUrl ?? nearbyImageUrl ?? enrichment?.imageUrl ?? initial?.imageUrl ?? null;
  // A caught species stores its Wikipedia text in English; when the server
  // fetched it in the UI language, show that version instead.
  const localizedInitial = locale !== "en" && initial?.lang === locale ? initial : null;
  const summary = localizedInitial?.summary ?? species?.summary ?? enrichment?.summary ?? initial?.summary ?? null;
  const imageAttribution = localizedInitial?.summary
    ? localizedInitial.imageAttribution
    : species?.imageAttribution ?? enrichment?.imageAttribution ?? initial?.imageAttribution ?? null;
  const sampleCallUrl = species?.sampleCallUrl ?? enrichment?.sampleCallUrl ?? null;
  const englishName = species?.commonName ?? enrichment?.commonName ?? initial?.commonName ?? scientificName;
  // The server already resolved the localized name (eBird), so SSR shows it.
  const commonName = speciesName(
    scientificName,
    locale !== "en" && initial ? initial.commonName : englishName,
  );

  // Rarity: use caught species tier, or fall back to the tier passed via URL (album locked cards).
  const rarityTier = species?.rarityTier ?? (nearbyParams?.get("tier") as import("@/lib/db").RarityTier | null) ?? null;
  const tier = rarityTier ? TIER_STYLES[rarityTier] : null;
  usePageCanvas(fromNearby ? "#BDD7EB" : "#5e9156");

  // With server-fetched data we render straight away (this is also what the
  // server sends to crawlers); local-only sections fill in once IndexedDB loads.
  // Without it, wait for the local DB and then the enrichment fetch.
  if (!initial && (species === null || sightings === undefined)) {
    return <div className="px-5 max-w-md mx-auto w-full">{t("loading")}</div>;
  }

  if (!initial && species === undefined && enrichment === null) {
    return <div className="px-5 max-w-md mx-auto w-full">{t("loading")}</div>;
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
            // Back to the list as the user left it, filters included.
            else if (from === "album" || from === "collection") router.push(`/collection${rememberedCollectionQuery()}`);
            else router.back();
          }}
          className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white transition-colors py-1 -ml-1"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          {t("back")}
        </button>
      </div>
      <div className="rounded-3xl overflow-hidden bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-xl shadow-black/10">
        <div className="aspect-square bg-surface-muted relative">
          {imageUrl ? (
            <BirdPhoto src={imageUrl} alt={commonName} className="w-full h-full object-cover" />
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
                  text: t("shareText", { name: commonName }),
                  url: window.location.href,
                }).catch(() => {});
              }}
              className="absolute top-3 right-3 flex items-center justify-center w-9 h-9 rounded-full bg-black/30 border border-white/30 shadow-lg text-white hover:bg-black/50 transition-colors"
              aria-label={t("share")}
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
              {t("caughtSummary", {
                count: species.totalCaught,
                date: format.dateTime(new Date(species.firstCaughtAt), { year: "numeric", month: "numeric", day: "numeric" }),
              })}
            </p>
          ) : fromAlbum && (
            <p className="text-sm font-medium text-white pt-0.5">
              {t("notCollected")}
            </p>
          )}
        </div>
      </div>

      {fromNearby && nearbyLocName && nearbyObsDt && (
        <section className={`${glassCard} p-4 space-y-3`}>
          <h2 className="font-semibold">{t("recentlyNearby")}</h2>
          <p className="text-sm text-white/60 flex items-center gap-1">
            <PinIcon className="w-3.5 h-3.5 shrink-0" />{nearbyLocName}
          </p>
          <p className="text-sm text-white/60">
            🗓 {format.dateTime(new Date(nearbyObsDt.replace(" ", "T")), {
              day: "numeric", month: "long", year: "numeric",
            })}
            {nearbyHowMany ? ` · ${t("individuals", { count: Number(nearbyHowMany) })}` : ""}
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
        <section className={`${glassCard} p-4 space-y-2`}>
          <h2 className="font-semibold">{t("about")}</h2>
          <p className="text-sm leading-relaxed">{summary}</p>
          {imageAttribution && (
            <p className="text-xs text-white/50">
              <a href={imageAttribution} target="_blank" rel="noopener noreferrer" className="underline">
                {t("sourceWikipedia")}
              </a>
            </p>
          )}
        </section>
      )}

      {(nearbyLoading || nearbyHotspots.length > 0) && (
        <section className={`${glassCard} p-4 space-y-3`}>
          <div>
            <h2 className="font-semibold">{t("spottedNearby")}</h2>
            <p className="text-xs text-white/60">{t("ebirdRange")}</p>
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
        <section className={`${glassCard} p-4 space-y-2`}>
          <h2 className="font-semibold">{t("referenceCall")}</h2>
          <p className="text-xs text-white/60">
            {t.rich("fromXenoCanto", {
              link: (chunks) => (
                <a href="https://xeno-canto.org/" target="_blank" rel="noopener noreferrer" className="underline">
                  {chunks}
                </a>
              ),
            })}
          </p>
          <audio src={sampleCallUrl} controls className="w-full" />
        </section>
      )}

      {sightings && sightings.some((s) => s.lat != null && s.lon != null) && (
        <section className={`${glassCard} p-4 space-y-3`}>
          <h2 className="font-semibold">{t("whereHeard")}</h2>
          <SightingsMap sightings={sightings} />
        </section>
      )}

      {sightings && sightings.length > 0 && (
        <section className={`${glassCard} p-4 space-y-3`}>
          <h2 className="font-semibold">{t("yourRecordings", { count: sightings.length })}</h2>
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
              {t("remove")}
            </button>
          ) : (
            <div className="rounded-2xl border border-red-400/40 bg-red-500/10 p-4 space-y-3 text-center">
              <p className="text-sm font-medium">{t("confirmDelete", { name: commonName })}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex-1 rounded-full bg-red-500 text-white text-sm font-medium py-2"
                >
                  {t("yesDelete")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 rounded-full bg-white/20 text-sm font-medium py-2"
                >
                  {t("cancel")}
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
  const t = useTranslations("Bird");
  const format = useFormatter();
  const url = useMemo(
    () => (sighting.audioBlob ? URL.createObjectURL(sighting.audioBlob) : null),
    [sighting.audioBlob],
  );

  return (
    <li className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="font-medium">
          {format.dateTime(new Date(sighting.recordedAt), { dateStyle: "short", timeStyle: "short" })}
        </span>
        <span className="font-mono text-white/60">
          {(sighting.confidence * 100).toFixed(0)}%
        </span>
      </div>
      <SightingLocation sighting={sighting} />
      {url ? (
        <audio src={url} controls className="w-full" />
      ) : (
        <p className="text-xs text-white/40 italic">{t("audioUnavailable")}</p>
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
