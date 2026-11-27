"use client";

import { useLiveQuery } from "dexie-react-hooks";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useTranslations } from "next-intl";

import { db, type Species } from "@/lib/db";
import { backfillEnrichment, backfillTaxonomy } from "@/lib/taxonomyBackfill";
import { TIER_STYLES, TIER_ORDER, tierFromProbability } from "@/lib/rarity";
import { useOrderLabel, useTierLabel } from "@/lib/i18nText";
import { getCachedSpeciesList } from "@/lib/sightings";
import type { RarityTier } from "@/lib/db";
import type { OrderHotspot } from "@/app/api/ebird/order-nearby/route";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { LockIcon } from "@/components/Icons";
import { getHomeLocation, haversineKm, countryFlag, geoErrorKind, type HomeLocation, type GeoErrorKind } from "@/lib/geo";
import { useSpeciesName } from "@/lib/useSpeciesName";
import { collectionFilterQuery, rememberCollectionQuery } from "@/lib/collectionFilters";
import { useSearchParams } from "next/navigation";
import { glassCard } from "@/lib/ui";
import { BirdPhoto } from "@/components/BirdPhoto";

type AlbumEntry = { scientificName: string; commonName: string; probability: number; order?: string };

// ─── Order-map singleton ──────────────────────────────────────────────────────
let _orderMapCache: Record<string, string> | null = null;
let _orderMapPromise: Promise<Record<string, string>> | null = null;

function getOrderMap(): Promise<Record<string, string>> {
  if (_orderMapCache) return Promise.resolve(_orderMapCache);
  if (!_orderMapPromise) {
    _orderMapPromise = fetch("/api/ebird/order-map")
      .then((r) => r.json() as Promise<Record<string, string>>)
      .then((map) => { _orderMapCache = map; return map; })
      .catch(() => ({} as Record<string, string>));
  }
  return _orderMapPromise;
}

const SightingsMap = dynamic(
  () => import("@/components/SightingsMap").then((m) => m.SightingsMap),
  { ssr: false, loading: () => <div className="h-64 w-full rounded-2xl bg-black/10 animate-pulse" /> },
);

const GEO_HELP_KEYS = {
  denied: "geoDenied",
  unavailable: "geoUnavailable",
  timeout: "geoTimeout",
  unsupported: "geoUnsupported",
} as const satisfies Record<GeoErrorKind, string>;

/** Stable empty album, so derived entries don't change identity each render. */
const NO_ENTRIES: AlbumEntry[] = [];

export default function CollectionPage() {
  usePageCanvas("#5e9156");
  const t = useTranslations("Collection");
  const tierLabel = useTierLabel();
  const orderLabel = useOrderLabel();

  type ResolvedLocation = { city: string | null; country: string | null; countryCode: string | null };

  const [albumSource, setAlbumSource] = useState<"local" | "home">("local");
  const [albumEntriesState, setAlbumEntries] = useState<AlbumEntry[] | null>(null);
  const [albumLocation, setAlbumLocation] = useState<ResolvedLocation | null>(null);
  // Persists local location so the "other" row is still labelled when on Home.
  const [localLocation, setLocalLocation] = useState<ResolvedLocation | null>(null);
  // Filters live in the URL (?rarity=&order=&caught=1) so going back to the
  // list — browser back or a bird page's Back link — restores them.
  const searchParams = useSearchParams();
  const [albumRarityFilter, setAlbumRarityFilter] = useState<RarityTier | null>(() => {
    const r = searchParams.get("rarity");
    return r && (TIER_ORDER as readonly string[]).includes(r) ? (r as RarityTier) : null;
  });
  const [albumOrderFilter, setAlbumOrderFilter] = useState<string | null>(() => searchParams.get("order"));
  const [collectionOnly, setCollectionOnly] = useState(() => searchParams.get("caught") === "1");
  useEffect(() => {
    const query = collectionFilterQuery({ rarity: albumRarityFilter, order: albumOrderFilter, caughtOnly: collectionOnly });
    window.history.replaceState(window.history.state, "", `/collection${query}`);
    rememberCollectionQuery(query);
  }, [albumRarityFilter, albumOrderFilter, collectionOnly]);
  const [sourceExpanded, setSourceExpanded] = useState(false);
  const [albumInfoOpen, setAlbumInfoOpen] = useState(false);
  const [homeLocation, setHomeLocation] = useState<HomeLocation | null | undefined>(undefined);
  // null = still determining, true = local≈home (no switcher), false = different locations
  const [localEqualsHome, setLocalEqualsHome] = useState<boolean | null>(null);
  const [findModalOpen, setFindModalOpen] = useState(false);
  const [findModalOrder, setFindModalOrder] = useState<string>("");
  const [findHotspots, setFindHotspots] = useState<OrderHotspot[] | null>(null);
  const [findLoading, setFindLoading] = useState(false);
  const [localCoords, setLocalCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [albumGeoError, setAlbumGeoError] = useState<GeoErrorKind | null>(null);
  const [isPending, startTransition] = useTransition();

  // Load saved home location once.
  useEffect(() => { getHomeLocation().then(setHomeLocation); }, []);

  function changeAlbumSource(src: "local" | "home") {
    setAlbumSource(src);
    setAlbumEntries(null);
    setAlbumLocation(null);

    setSourceExpanded(false);
  }

  // The home album is empty until a home location is set; otherwise the album
  // effect below fills the entries once the home location has been read.
  const albumEntries = albumSource === "home" && homeLocation === null ? NO_ENTRIES : albumEntriesState;
  const albumLoading = albumEntries === null && homeLocation !== undefined;

  const allSpecies = useLiveQuery(() => db().species.toArray(), []);

  useEffect(() => { backfillTaxonomy(); backfillEnrichment(); }, []);
  useEffect(() => { getOrderMap(); }, []);

  // Fetch BirdNET species list for the album.
  // Waits for homeLocation to be resolved before proceeding so we can compare
  // local vs home coordinates before deciding which album to load.
  useEffect(() => {
    if (albumEntries !== null) return;
    if (homeLocation === undefined) return; // IndexedDB not read yet



    function fetchAlbum(lat: number, lng: number, isLocal: boolean) {
      fetch(`/api/reverse-geocode?lat=${lat.toFixed(2)}&lon=${lng.toFixed(2)}`)
        .then((r) => r.json())
        .then((d) => {
          const loc = { city: d.city ?? null, country: d.country ?? null, countryCode: d.countryCode ?? null };
          setAlbumLocation(loc);
          if (isLocal) setLocalLocation(loc);
        })
        .catch(() => {});

      getCachedSpeciesList(lat, lng)
        .then((list) => {
          const sorted: AlbumEntry[] = [...list].sort((a, b) =>
            a.commonName.localeCompare(b.commonName),
          );
          setAlbumEntries(sorted);

          getOrderMap().then((orderMap) => {
            setAlbumEntries((prev) =>
              prev ? prev.map((e) => ({ ...e, order: orderMap[e.scientificName] })) : prev,
            );
          });
        })
        .catch(() => { setAlbumEntries([]); });
    }

    if (albumSource === "home") {
      // No home location: albumEntries is derived as [] above, nothing to fetch.
      if (homeLocation) fetchAlbum(homeLocation.lat, homeLocation.lon, false);
    } else {
      // Local source: compare with home to decide whether to show switcher.
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;
          setLocalCoords({ lat, lng });
          if (homeLocation && haversineKm(homeLocation.lat, homeLocation.lon, lat, lng) < 50) {
            // Same city as home — silently use home album, hide switcher.
            setLocalEqualsHome(true);
            setAlbumSource("home");
            // albumEntries still null + albumSource now "home" → effect re-runs → home branch executes.
          } else {
            setLocalEqualsHome(homeLocation ? false : null);
            fetchAlbum(lat, lng, true);
          }
        },
        (err) => { setAlbumGeoError(geoErrorKind(err)); setAlbumEntries([]); },
        { maximumAge: 300_000 },
      );
    }
  }, [albumEntries, albumSource, homeLocation]);

  function handleFind() {
    if (!albumOrderFilter) return;
    const activeOrder: string = albumOrderFilter;
    setFindModalOrder(activeOrder);
    setFindModalOpen(true);
    setFindHotspots(null);
    setFindLoading(true);

    function fetchHotspots(lat: number, lng: number) {
      fetch(`/api/ebird/order-nearby?orders=${encodeURIComponent(activeOrder)}&lat=${lat}&lng=${lng}`)
        .then((r) => r.json())
        .then((data) => { setFindHotspots(Array.isArray(data) ? data : []); setFindLoading(false); })
        .catch(() => { setFindHotspots([]); setFindLoading(false); });
    }

    if (localCoords) {
      fetchHotspots(localCoords.lat, localCoords.lng);
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;
          setLocalCoords({ lat, lng });
          fetchHotspots(lat, lng);
        },
        () => { setFindHotspots([]); setFindLoading(false); },
        { maximumAge: 300_000 },
      );
    }
  }

  const caughtMap = useMemo(() => {
    const map = new Map<string, Species>();
    for (const s of allSpecies ?? []) map.set(s.scientificName, s);
    return map;
  }, [allSpecies]);

  const albumOrders = useMemo(() => {
    if (!albumEntries) return [];
    const set = new Set(albumEntries.map((e) => e.order).filter(Boolean) as string[]);
    return Array.from(set).sort((a, b) => orderLabel(a).localeCompare(orderLabel(b)));
  }, [albumEntries, orderLabel]);

  // Orders present only in caught species — used when collectionOnly is active.
  const collectionOrders = useMemo(() => {
    const set = new Set(
      Array.from(caughtMap.values()).map((s) => s.order).filter(Boolean) as string[],
    );
    return Array.from(set).sort((a, b) => orderLabel(a).localeCompare(orderLabel(b)));
  }, [caughtMap, orderLabel]);

  const visibleOrders = collectionOnly ? collectionOrders : albumOrders;

  const albumRarities = useMemo(() => {
    if (collectionOnly) {
      // Rarity chips reflect what's actually in the collection.
      const set = new Set(Array.from(caughtMap.values()).map((s) => s.rarityTier));
      return TIER_ORDER.filter((t) => set.has(t));
    }
    if (!albumEntries) return [] as RarityTier[];
    const set = new Set(albumEntries.map((e) => {
      const caught = caughtMap.get(e.scientificName);
      return caught ? caught.rarityTier : tierFromProbability(e.probability);
    }));
    return TIER_ORDER.filter((t) => set.has(t));
  }, [albumEntries, caughtMap, collectionOnly]);

  // Quick-lookup for album entries by scientific name (used in collection mode).
  const albumEntryMap = useMemo(
    () => new Map((albumEntries ?? []).map((e) => [e.scientificName, e])),
    [albumEntries],
  );

  const filteredAlbumEntries = useMemo(() => {
    if (!albumEntries) return null;

    if (collectionOnly) {
      // Base on ALL caught species so birds recorded elsewhere still appear.
      return Array.from(caughtMap.values())
        .map((s): AlbumEntry => ({
          scientificName: s.scientificName,
          commonName: s.commonName,
          probability: albumEntryMap.get(s.scientificName)?.probability ?? 0,
          order: s.order ?? albumEntryMap.get(s.scientificName)?.order,
        }))
        .filter((e) => {
          if (albumOrderFilter && e.order !== albumOrderFilter) return false;
          if (albumRarityFilter && caughtMap.get(e.scientificName)?.rarityTier !== albumRarityFilter) return false;
          return true;
        })
        .sort((a, b) => a.commonName.localeCompare(b.commonName));
    }

    return albumEntries.filter((e) => {
      if (albumOrderFilter && e.order !== albumOrderFilter) return false;
      if (albumRarityFilter) {
        const caught = caughtMap.get(e.scientificName);
        const tier = caught ? caught.rarityTier : tierFromProbability(e.probability);
        if (tier !== albumRarityFilter) return false;
      }
      return true;
    });
  }, [albumEntries, albumEntryMap, albumOrderFilter, albumRarityFilter, collectionOnly, caughtMap]);

  // Build "Local Album : City, Country 🏴" style labels.
  function sourceLabel(src: "local" | "home", loc: { city: string | null; country: string | null; countryCode: string | null } | null): string {
    const prefix = src === "local" ? t("localAlbum") : t("homeAlbum");
    const place = loc?.city && loc?.country
      ? `${loc.city}, ${loc.country} ${countryFlag(loc.countryCode ?? null)}`
      : null;
    return place ? t("albumWithPlace", { album: prefix, place }) : prefix;
  }

  const currentLabel = sourceLabel(albumSource, albumLocation);

  // The "other" source and its cached location label.
  const otherSource = albumSource === "local" ? "home" : "local";
  const otherLoc = otherSource === "home"
    ? (homeLocation ? { city: homeLocation.city, country: homeLocation.country, countryCode: homeLocation?.countryCode ?? null } : null)
    : localLocation;
  const otherLabel = sourceLabel(otherSource, otherLoc);

  // Show the source switcher chevron only when home is saved AND local ≠ home.
  const canSwitchSource = localEqualsHome === false;
  const noHomeSet = albumSource === "home" && homeLocation === null && !albumLoading;

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        aria-hidden
        className="fixed inset-0 z-0 flex justify-center pointer-events-none select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/backgrounds/golden-pheasant.svg"
          alt=""
          className="w-full max-w-md h-full object-cover object-top block"
        />
      </div>

      <div className="relative z-10 max-w-md mx-auto w-full px-5 flex flex-col gap-4">
        <div aria-hidden className="h-[34vh] sm:h-64" />

        {/* ── Header ── */}
        <header className={`flex items-center justify-between ${glassCard} px-4 py-2`}>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{t("title")}</h1>
          <span className="text-sm text-white/60">
            {albumEntries ? `${caughtMap.size} / ${albumEntries.length}` : `${caughtMap.size}`}
          </span>
        </header>

        {/* ── No home set (an empty list for a saved home is a load error, shown below) ── */}
        {noHomeSet && (
          <div className={`${glassCard} px-4 py-3 space-y-2`}>
            <p className="text-sm font-semibold text-white">{t("noHomeTitle")}</p>
            <p className="text-xs text-white/60">{t("noHomeBody")}</p>
          </div>
        )}

        {/* ── Unified filter card ── */}
        {albumEntries && albumEntries.length > 0 && (
          <div className={`${glassCard} overflow-hidden`}>

            {/* Row 1 — Album source */}
            <div className="px-4 pt-4 pb-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!canSwitchSource}
                  onClick={() => canSwitchSource && setSourceExpanded((v) => !v)}
                  className="flex items-center gap-1.5 min-w-0 text-left"
                >
                  <span className="text-sm font-semibold text-white leading-tight truncate">
                    {currentLabel}
                  </span>
                  {canSwitchSource && (
                    <svg
                      viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}
                      strokeLinecap="round" strokeLinejoin="round"
                      className={`w-4 h-4 text-white/50 shrink-0 transition-transform ${sourceExpanded ? "rotate-180" : ""}`}
                      aria-hidden
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  )}
                </button>

                {/* Info button */}
                <button
                  type="button"
                  onClick={() => setAlbumInfoOpen(true)}
                  aria-label={t("aboutAlbum")}
                  className="shrink-0 w-5 h-5 rounded-full border border-white/40 text-white/50 hover:text-white hover:border-white/70 transition-colors flex items-center justify-center text-[11px] font-semibold leading-none relative after:absolute after:inset-[-12px] after:content-['']"
                >
                  i
                </button>
              </div>

              {/* Expanded: single row for the other source */}
              {sourceExpanded && (
                <button
                  type="button"
                  onClick={() => changeAlbumSource(otherSource)}
                  className="mt-2 text-sm text-white/60 hover:text-white transition-colors text-left"
                >
                  {otherLabel}
                </button>
              )}
            </div>

            <div className="border-t border-white/15 mx-4" />

            {/* Row 2 — Rarity chips */}
            <div className="flex gap-2 overflow-x-auto px-4 py-3">
              <RarityChip label={t("all")} active={albumRarityFilter === null} onClick={() => startTransition(() => setAlbumRarityFilter(null))} />
              {albumRarities.map((tier) => (
                <RarityChip
                  key={tier}
                  label={tierLabel(tier)}
                  active={albumRarityFilter === tier}
                  onClick={() => startTransition(() => setAlbumRarityFilter(albumRarityFilter === tier ? null : tier))}
                />
              ))}
            </div>

            <div className="border-t border-white/15 mx-4" />

            {/* Row 3 — Order dropdown + collection toggle */}
            <div className="flex gap-2 items-center px-4 py-3">
              {visibleOrders.length > 1 && (
                <SelectFilter value={albumOrderFilter ?? ""} onChange={(v) => startTransition(() => setAlbumOrderFilter(v || null))} className="flex-1">
                  <option value="">{t("allOrders")}</option>
                  {visibleOrders.map((o) => <option key={o} value={o}>{orderLabel(o)}</option>)}
                </SelectFilter>
              )}
              <button
                type="button"
                onClick={() => {
                  startTransition(() => {
                    const next = !collectionOnly;
                    setCollectionOnly(next);
                    // Drop the order filter if it won't exist in the new view.
                    if (albumOrderFilter) {
                      const nextOrders = next ? collectionOrders : albumOrders;
                      if (!nextOrders.includes(albumOrderFilter)) setAlbumOrderFilter(null);
                    }
                  });
                }}
                className="shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium bg-white/10 border border-white/30 text-white/70 hover:text-white transition-colors"
              >
                {collectionOnly ? t("showFullAlbum") : t("showCaptured")}
              </button>
            </div>
          </div>
        )}

        {/* ── Species grid ── */}
        {albumLoading ? (
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="rounded-2xl aspect-[3/4] bg-foreground/10 animate-pulse" />
            ))}
          </div>
        ) : albumEntries && albumEntries.length === 0 && !noHomeSet ? (
          <div className={`${glassCard} px-4 py-5 text-center space-y-3`}>
            <p className="text-white/70 text-sm leading-snug">
              {albumGeoError ? t(GEO_HELP_KEYS[albumGeoError]) : t("loadError")}
            </p>
            <button
              type="button"
              onClick={() => { setAlbumGeoError(null); setAlbumEntries(null); }}
              className="rounded-full bg-white/20 border border-white/30 text-white text-xs font-medium py-2 px-4 active:scale-95 transition-transform"
            >
              {t("tryAgain")}
            </button>
          </div>
        ) : albumEntries ? (
          <>
            {filteredAlbumEntries && filteredAlbumEntries.length === 0 && collectionOnly ? (
              <EmptyState />
            ) : (
              <VirtualAlbumGrid
                entries={filteredAlbumEntries ?? []}
                caughtMap={caughtMap}
                isPending={isPending}
              />
            )}

            {albumOrderFilter && filteredAlbumEntries && filteredAlbumEntries.length > 0 && (
              <button
                type="button"
                onClick={() => handleFind()}
                className="w-full rounded-full bg-leaf text-white text-sm font-semibold py-3 px-6 shadow-lg shadow-black/20 active:scale-95 transition mb-4"
              >
                {t("whereToFind", { order: orderLabel(albumOrderFilter) })}
              </button>
            )}
          </>
        ) : null}
      </div>

      {albumInfoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="album-info-title"
          className="fixed inset-0 z-50 flex items-center justify-center px-6 bg-black/50"
          onClick={() => setAlbumInfoOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/30 p-6 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="album-info-title" className="font-semibold text-white">{t("aboutAlbum")}</h2>
            <p className="text-sm text-white/80 leading-relaxed">
              {t("aboutAlbumBody")}
            </p>
            <button
              type="button"
              onClick={() => setAlbumInfoOpen(false)}
              className="w-full rounded-full bg-white/20 text-white text-sm font-medium py-2"
            >
              {t("gotIt")}
            </button>
          </div>
        </div>
      )}

      {findModalOpen && (
        <FindOrderModal
          orderName={orderLabel(findModalOrder)}
          hotspots={findHotspots}
          loading={findLoading}
          onClose={() => setFindModalOpen(false)}
        />
      )}
    </div>
  );
}

// ─── Virtualized album grid ───────────────────────────────────────────────────

const COLS = 3;
// Estimated row height: square card (~114px on 390px screen) + text label (~36px) + gap (12px)
const ROW_HEIGHT = 170;

function VirtualAlbumGrid({
  entries,
  caughtMap,
  isPending,
}: {
  entries: AlbumEntry[];
  caughtMap: Map<string, Species>;
  isPending: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  // Measure the container's distance from the top of the document after each
  // render; only a change triggers another render.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs after every render on purpose; the equality check stops the loop
  useLayoutEffect(() => {
    const top = containerRef.current?.offsetTop ?? 0;
    if (top !== scrollMargin) setScrollMargin(top);
  });

  // Group flat list into rows of COLS.
  const rows = useMemo(() => {
    const result: AlbumEntry[][] = [];
    for (let i = 0; i < entries.length; i += COLS) {
      result.push(entries.slice(i, i + COLS));
    }
    return result;
  }, [entries]);

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: 3,
    scrollMargin,
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div
      ref={containerRef}
      style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}
      className={`transition-opacity duration-150 ${isPending ? "opacity-60" : "opacity-100"}`}
    >
      {virtualItems.map((virtualRow) => {
        const rowEntries = rows[virtualRow.index];
        return (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
            }}
            className="grid grid-cols-3 gap-3 pb-3"
          >
            {rowEntries.map((entry) => {
              const caught = caughtMap.get(entry.scientificName);
              return caught ? (
                <CaughtAlbumCard key={entry.scientificName} species={caught} />
              ) : (
                <LockedAlbumCard key={entry.scientificName} entry={entry} />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ─── Album cards ─────────────────────────────────────────────────────────────

function CaughtAlbumCard({ species }: { species: Species }) {
  const tierLabel = useTierLabel();
  const speciesName = useSpeciesName();
  const tier = TIER_STYLES[species.rarityTier];
  return (
    <a href={`/birds/${encodeURIComponent(species.scientificName)}?from=collection`} className="block rounded-2xl overflow-hidden bg-neutral-950/45 backdrop-blur-sm border border-white/15 shadow-md active:scale-95 transition-transform">
      <div className="aspect-square bg-surface-muted relative">
        {species.imageUrl ? (
          <BirdPhoto src={species.imageUrl} alt={speciesName(species.scientificName, species.commonName)} className="w-full h-full object-cover" />
        ) : (
          <div className="flex items-center justify-center h-full text-3xl">🐦</div>
        )}
        <span className={`absolute top-1.5 left-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ring-1 ${tier.bg} ${tier.ring} ${tier.text}`}>
          ★ {tierLabel(species.rarityTier)}
        </span>
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[11px] font-medium leading-tight line-clamp-2 text-white">{speciesName(species.scientificName, species.commonName)}</p>
      </div>
    </a>
  );
}

function LockedAlbumCard({ entry }: { entry: AlbumEntry }) {
  const tierLabel = useTierLabel();
  const speciesName = useSpeciesName();
  const tier = tierFromProbability(entry.probability);
  const tierStyle = TIER_STYLES[tier];
  return (
    <a href={`/birds/${encodeURIComponent(entry.scientificName)}?from=album&tier=${tier}`} className="block rounded-2xl overflow-hidden bg-white/60 backdrop-blur-sm border border-white/80 active:scale-95 transition-transform">
      <div className="aspect-square bg-black/8 relative flex items-center justify-center">
        <LockIcon className="w-8 h-8 text-gray-800/20" />
        <span className={`absolute top-1.5 left-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ring-1 ${tierStyle.bg} ${tierStyle.ring} ${tierStyle.text}`}>
          ★ {tierLabel(tier)}
        </span>
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[11px] font-medium leading-tight line-clamp-2 text-gray-800/70">{speciesName(entry.scientificName, entry.commonName)}</p>
      </div>
    </a>
  );
}

function FindOrderModal({
  orderName,
  hotspots,
  loading,
  onClose,
}: {
  orderName: string;
  hotspots: OrderHotspot[] | null;
  loading: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Collection");
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="find-order-title"
      className="fixed inset-0 z-50 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/30 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 id="find-order-title" className="font-semibold text-white">{t("findNearbyTitle", { order: orderName })}</h2>
            <p className="text-xs text-white/60">{t("ebirdRange")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/20 text-white text-sm font-medium py-1.5 px-4"
          >
            {t("close")}
          </button>
        </div>

        {loading && (
          <div className="h-64 w-full rounded-2xl bg-white/10 animate-pulse flex items-center justify-center">
            <p className="text-sm text-white/50">{t("searching")}</p>
          </div>
        )}

        {!loading && hotspots && hotspots.length === 0 && (
          <p className="text-sm text-white/60 text-center py-8">
            {t("noRecent")}
          </p>
        )}

        {!loading && hotspots && hotspots.length > 0 && (
          <>
            <SightingsMap
              sightings={hotspots.map((h) => ({
                id: h.locId,
                lat: h.lat,
                lon: h.lng,
                recordedAt: h.lastObsDt,
                city: h.locName,
              }))}
              color="blue"
            />
            <ul className="space-y-2 max-h-48 overflow-y-auto">
              {hotspots.slice(0, 8).map((h) => (
                <li key={h.locId} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{h.locName}</p>
                    <p className="text-xs text-white/50 truncate">
                      {h.speciesSeen.slice(0, 3).join(", ")}
                      {h.speciesSeen.length > 3 ? ` ${t("moreSpecies", { count: h.speciesSeen.length - 3 })}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-mono text-white/60">{h.count}×</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

function SelectFilter({
  value,
  onChange,
  children,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none rounded-xl bg-white/10 border border-white/30 text-sm pl-3 pr-8 py-1.5 text-white/80"
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/40"
        viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"
        aria-hidden
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}

function RarityChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium border transition ${
        active
          ? "bg-leaf text-white border-leaf"
          : "bg-white/10 border-white/30 text-white/70"
      }`}
    >
      {label}
    </button>
  );
}

function EmptyState() {
  const t = useTranslations("Collection");
  return (
    <div className={`${glassCard} p-6 text-center space-y-3`}>
      <p className="font-medium text-white">{t("emptyTitle")}</p>
      <p className="text-sm text-white/60">
        {t("emptyBody")}
      </p>
      <Link href="/" className="inline-block rounded-full bg-leaf text-white font-medium py-2 px-5">
        {t("startRecording")}
      </Link>
    </div>
  );
}
