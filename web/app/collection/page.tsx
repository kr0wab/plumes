"use client";

import { useLiveQuery } from "dexie-react-hooks";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { SpeciesCard } from "@/components/SpeciesCard";
import { db, type Species } from "@/lib/db";
import { backfillTaxonomy } from "@/lib/taxonomyBackfill";
import { TIER_STYLES, TIER_ORDER, compareTier, tierLabel, tierFromProbability } from "@/lib/rarity";
import { orderLabel } from "@/lib/taxonomy";
import { getCachedSpeciesList } from "@/lib/sightings";
import type { RarityTier } from "@/lib/db";
import type { OrderHotspot } from "@/app/api/ebird/order-nearby/route";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { LockIcon } from "@/components/Icons";
import { getHomeLocation } from "@/lib/geo";

type ViewMode = "grid" | "album";
type AlbumEntry = { scientificName: string; commonName: string; probability: number; order?: string };

/** Convert an ISO 3166-1 alpha-2 country code to a flag emoji. */
function countryFlag(code: string | null): string {
  if (!code || code.length !== 2) return "";
  return [...code.toUpperCase()].map((c) => String.fromCodePoint(c.charCodeAt(0) + 0x1F1A5)).join("");
}

// ─── Order-map singleton ──────────────────────────────────────────────────────
// Fetched once per session at collection page mount, stored at module level so
// switching between Grid/Album tabs never re-downloads it.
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

type SortKey = "rarity" | "az" | "caught" | "recent";

const SORT_LABELS: Record<SortKey, string> = {
  rarity: "Rarest first",
  az: "A–Z",
  caught: "Most caught",
  recent: "Most recent",
};

function sortSpecies(species: Species[], sort: SortKey): Species[] {
  return [...species].sort((a, b) => {
    switch (sort) {
      case "rarity": {
        const r = compareTier(b.rarityTier, a.rarityTier);
        return r !== 0 ? r : a.commonName.localeCompare(b.commonName);
      }
      case "az":
        return a.commonName.localeCompare(b.commonName);
      case "caught":
        return b.totalCaught - a.totalCaught;
      case "recent":
        return b.firstCaughtAt.localeCompare(a.firstCaughtAt);
    }
  });
}

const VIEW_MODE_KEY = "plumes_collection_view";

export default function CollectionPage() {
  usePageCanvas("#5e9156");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Restore persisted view mode after hydration (can't read sessionStorage on the server).
  useEffect(() => {
    const saved = sessionStorage.getItem(VIEW_MODE_KEY) as ViewMode | null;
    if (saved) setViewMode(saved);
  }, []);

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    sessionStorage.setItem(VIEW_MODE_KEY, mode);
  }
  const [sort, setSort] = useState<SortKey>("rarity");
  const [rarityFilter, setRarityFilter] = useState<RarityTier | null>(null);
  const [orderFilter, setOrderFilter] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string | null>(null);
  const [findModalOpen, setFindModalOpen] = useState(false);
  const [findModalOrder, setFindModalOrder] = useState<string>("");
  const [findHotspots, setFindHotspots] = useState<OrderHotspot[] | null>(null);
  const [findLoading, setFindLoading] = useState(false);
  const [albumSource, setAlbumSource] = useState<"local" | "home">("local");
  const [albumEntries, setAlbumEntries] = useState<AlbumEntry[] | null>(null);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumLocation, setAlbumLocation] = useState<{ city: string | null; country: string | null; countryCode: string | null } | null>(null);
  const [albumRarityFilter, setAlbumRarityFilter] = useState<RarityTier | null>(null);
  const [albumOrderFilter, setAlbumOrderFilter] = useState<string | null>(null);

  function changeAlbumSource(src: "local" | "home") {
    setAlbumSource(src);
    setAlbumEntries(null);
    setAlbumLocation(null);
    setAlbumLoading(false);
  }
  const allSpecies = useLiveQuery(() => db().species.toArray(), []);
  const allSightings = useLiveQuery(() => db().sightings.toArray(), []);

  // Backfill taxonomy for species that don't have an order yet.
  useEffect(() => {
    backfillTaxonomy();
  }, []);

  // Pre-warm the order map at mount so it's ready before the user taps "Album".
  useEffect(() => { getOrderMap(); }, []);

  // Fetch BirdNET species list for the album view.
  // Phase 1: show the grid as soon as the species list resolves (IndexedDB-cached after first use).
  // Phase 2: enrich with order data progressively once the order map resolves.
  useEffect(() => {
    if (viewMode !== "album" || albumEntries !== null) return;
    setAlbumLoading(true);

    async function fetchAlbum(lat: number, lng: number) {
      fetch(`/api/reverse-geocode?lat=${lat}&lon=${lng}`)
        .then((r) => r.json())
        .then((d) => setAlbumLocation({ city: d.city ?? null, country: d.country ?? null, countryCode: d.countryCode ?? null }))
        .catch(() => {});

      getCachedSpeciesList(lat, lng)
        .then((list) => {
          const sorted: AlbumEntry[] = [...list].sort((a, b) =>
            a.commonName.localeCompare(b.commonName),
          );
          setAlbumEntries(sorted);
          setAlbumLoading(false);
          getOrderMap().then((orderMap) => {
            setAlbumEntries((prev) =>
              prev ? prev.map((e) => ({ ...e, order: orderMap[e.scientificName] })) : prev,
            );
          });
        })
        .catch(() => { setAlbumEntries([]); setAlbumLoading(false); });
    }

    if (albumSource === "home") {
      getHomeLocation().then((home) => {
        if (home) {
          fetchAlbum(home.lat, home.lon);
        } else {
          // No home set — show helpful empty state
          setAlbumEntries([]);
          setAlbumLoading(false);
        }
      });
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchAlbum(pos.coords.latitude, pos.coords.longitude),
        () => { setAlbumEntries([]); setAlbumLoading(false); },
        { maximumAge: 300_000 },
      );
    }
  }, [viewMode, albumEntries, albumSource]);

  function handleFind(order?: string) {
    const activeOrder = order ?? orderFilter;
    if (!activeOrder) return;
    setFindModalOrder(activeOrder);
    setFindModalOpen(true);
    setFindHotspots(null);
    setFindLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        fetch(`/api/ebird/order-nearby?orders=${encodeURIComponent(activeOrder)}&lat=${lat}&lng=${lng}`)
          .then((r) => r.json())
          .then((data) => { setFindHotspots(Array.isArray(data) ? data : []); setFindLoading(false); })
          .catch(() => { setFindHotspots([]); setFindLoading(false); });
      },
      () => { setFindHotspots([]); setFindLoading(false); },
      { maximumAge: 300_000 },
    );
  }

  const caughtMap = useMemo(() => {
    const map = new Map<string, Species>();
    for (const s of allSpecies ?? []) map.set(s.scientificName, s);
    return map;
  }, [allSpecies]);

  // Album filters derived from enriched entries
  const albumOrders = useMemo(() => {
    if (!albumEntries) return [];
    const set = new Set(albumEntries.map((e) => e.order).filter(Boolean) as string[]);
    return Array.from(set).sort((a, b) => orderLabel(a).localeCompare(orderLabel(b)));
  }, [albumEntries]);

  const albumRarities = useMemo(() => {
    if (!albumEntries) return [] as RarityTier[];
    const set = new Set(albumEntries.map((e) => {
      const caught = caughtMap.get(e.scientificName);
      return caught ? caught.rarityTier : tierFromProbability(e.probability);
    }));
    return TIER_ORDER.filter((t) => set.has(t));
  }, [albumEntries, caughtMap]);

  const filteredAlbumEntries = useMemo(() => {
    if (!albumEntries) return null;
    return albumEntries.filter((e) => {
      if (albumOrderFilter && e.order !== albumOrderFilter) return false;
      if (albumRarityFilter) {
        const caught = caughtMap.get(e.scientificName);
        const tier = caught ? caught.rarityTier : tierFromProbability(e.probability);
        if (tier !== albumRarityFilter) return false;
      }
      return true;
    });
  }, [albumEntries, albumOrderFilter, albumRarityFilter, caughtMap]);

  const orders = useMemo(() => {
    if (!allSpecies) return [];
    const set = new Set(allSpecies.map((s) => s.order).filter(Boolean) as string[]);
    return Array.from(set).sort((a, b) => orderLabel(a).localeCompare(orderLabel(b)));
  }, [allSpecies]);

  // Map scientificName → countries recorded in sightings
  const countryMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const s of allSightings ?? []) {
      if (!s.country) continue;
      if (!map.has(s.scientificName)) map.set(s.scientificName, new Set());
      map.get(s.scientificName)!.add(s.country);
    }
    return map;
  }, [allSightings]);

  const countries = useMemo(() => {
    const set = new Set<string>();
    for (const cs of countryMap.values()) for (const c of cs) set.add(c);
    return Array.from(set).sort();
  }, [countryMap]);

  const species = useMemo(() => {
    if (!allSpecies) return undefined;
    let filtered = allSpecies;
    if (rarityFilter) filtered = filtered.filter((s) => s.rarityTier === rarityFilter);
    if (orderFilter) filtered = filtered.filter((s) => s.order === orderFilter);
    if (countryFilter) filtered = filtered.filter((s) => countryMap.get(s.scientificName)?.has(countryFilter));
    return sortSpecies(filtered, sort);
  }, [allSpecies, rarityFilter, orderFilter, countryFilter, sort, countryMap]);

  // Rarity tiers actually present in collection (for filter chips).
  const presentTiers = useMemo(() => {
    if (!allSpecies) return [];
    const set = new Set(allSpecies.map((s) => s.rarityTier));
    return TIER_ORDER.filter((t) => set.has(t));
  }, [allSpecies]);

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 z-0 flex justify-center pointer-events-none select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/backgrounds/golden-pheasant.svg" alt="" className="w-full max-w-md h-auto block" />
      </div>

      <div className="relative z-10 max-w-md mx-auto w-full px-5 flex flex-col gap-4">
        <div aria-hidden className="h-[42vh] sm:h-80" />

        <header className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm px-4 py-2">
          <h1 className="text-2xl font-semibold tracking-tight">Collection</h1>
          <div className="flex items-center gap-2">
            <span className="text-sm text-foreground/60">
              {viewMode === "album" && albumEntries
                ? `${caughtMap.size} / ${albumEntries.length}`
                : `${species?.length ?? 0}${allSpecies && species?.length !== allSpecies.length ? ` / ${allSpecies.length}` : ""}`
              }
            </span>
            <div className="flex rounded-lg overflow-hidden border border-border/60 text-xs font-medium">
              <button
                type="button"
                onClick={() => changeViewMode("grid")}
                className={`px-3 py-1 transition ${viewMode === "grid" ? "bg-leaf text-white" : "bg-background/85 text-foreground/60"}`}
              >
                Grid
              </button>
              <button
                type="button"
                onClick={() => changeViewMode("album")}
                className={`px-3 py-1 transition ${viewMode === "album" ? "bg-leaf text-white" : "bg-background/85 text-foreground/60"}`}
              >
                Album
              </button>
            </div>
          </div>
        </header>

        {/* Album source toggle */}
        {viewMode === "album" && (
          <div className="flex rounded-full bg-black/10 p-0.5 text-sm font-medium self-start">
            {(["local", "home"] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => changeAlbumSource(src)}
                className={`flex-1 rounded-full px-4 py-1.5 transition-colors ${
                  albumSource === src
                    ? "bg-white text-foreground shadow-sm"
                    : "text-foreground/60 hover:text-foreground"
                }`}
              >
                {src === "local" ? "📍 Local" : "🏠 Home"}
              </button>
            ))}
          </div>
        )}

        {/* Album note */}
        {viewMode === "album" && !albumLoading && albumEntries && albumEntries.length > 0 && (
          <div className="rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm px-4 py-3 space-y-0.5">
            <p className="text-sm font-semibold">
              {albumLocation?.city && albumLocation?.country
                ? `${albumSource === "home" ? "Home" : "Local"} album · ${albumLocation.city}, ${albumLocation.country} ${countryFlag(albumLocation.countryCode)}`
                : albumSource === "home" ? "Home album" : "Album for your area"}
            </p>
            <p className="text-xs text-foreground/60 leading-relaxed">
              {albumSource === "home"
                ? "All species expected near your home location this week."
                : "All species expected in your current location this week."}
            </p>
          </div>
        )}

        {/* No home set message */}
        {viewMode === "album" && albumSource === "home" && !albumLoading && albumEntries?.length === 0 && (
          <div className="rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm px-4 py-3 space-y-2">
            <p className="text-sm font-semibold">No home location set</p>
            <p className="text-xs text-foreground/60">Set your home location on the Profile page to see your home album.</p>
          </div>
        )}

        {/* Filters — grid mode only */}
        {viewMode === "grid" && allSpecies && allSpecies.length > 0 && (
          <div className="flex flex-col gap-2">
            {/* Rarity chips */}
            <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-5 px-5">
              <RarityChip
                label="All"
                active={rarityFilter === null}
                onClick={() => setRarityFilter(null)}
              />
              {presentTiers.map((tier) => (
                <RarityChip
                  key={tier}
                  label={tierLabel(tier)}
                  active={rarityFilter === tier}
                  onClick={() => setRarityFilter(rarityFilter === tier ? null : tier)}
                />
              ))}
            </div>

            {/* Order + Country + Sort row */}
            <div className="flex gap-2">
              {orders.length > 1 && (
                <SelectFilter value={orderFilter ?? ""} onChange={(v) => setOrderFilter(v || null)}>
                  <option value="">All orders</option>
                  {orders.map((o) => <option key={o} value={o}>{orderLabel(o)}</option>)}
                </SelectFilter>
              )}
              {countries.length > 1 && (
                <SelectFilter value={countryFilter ?? ""} onChange={(v) => setCountryFilter(v || null)}>
                  <option value="">All countries</option>
                  {countries.map((c) => <option key={c} value={c}>{c}</option>)}
                </SelectFilter>
              )}
              <SelectFilter value={sort} onChange={(v) => setSort(v as SortKey)}>
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>{SORT_LABELS[k]}</option>
                ))}
              </SelectFilter>
            </div>
          </div>
        )}

        {viewMode === "album" ? (
          albumLoading ? (
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="rounded-2xl aspect-[3/4] bg-foreground/10 animate-pulse" />
              ))}
            </div>
          ) : albumEntries && albumEntries.length === 0 ? (
            <p className="text-foreground/60 text-sm">Could not load regional species list. Make sure location access is enabled.</p>
          ) : albumEntries ? (
            <>
              {/* Album filters */}
              <div className="flex flex-col gap-2">
                {/* Rarity chips */}
                <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-5 px-5">
                  <RarityChip label="All" active={albumRarityFilter === null} onClick={() => setAlbumRarityFilter(null)} />
                  {albumRarities.map((tier) => (
                    <RarityChip
                      key={tier}
                      label={tierLabel(tier)}
                      active={albumRarityFilter === tier}
                      onClick={() => setAlbumRarityFilter(albumRarityFilter === tier ? null : tier)}
                    />
                  ))}
                </div>
                {/* Order dropdown */}
                {albumOrders.length > 1 && (
                  <SelectFilter value={albumOrderFilter ?? ""} onChange={(v) => setAlbumOrderFilter(v || null)} className="flex-none w-full">
                    <option value="">All orders</option>
                    {albumOrders.map((o) => <option key={o} value={o}>{orderLabel(o)}</option>)}
                  </SelectFilter>
                )}
              </div>

            <div className="grid grid-cols-3 gap-3">
              {filteredAlbumEntries?.map((entry) => {
                const caught = caughtMap.get(entry.scientificName);
                return caught ? (
                  <CaughtAlbumCard key={entry.scientificName} species={caught} />
                ) : (
                  <LockedAlbumCard key={entry.scientificName} entry={entry} />
                );
              })}
            </div>

            {albumOrderFilter && filteredAlbumEntries && filteredAlbumEntries.length > 0 && (
              <button
                type="button"
                onClick={() => handleFind(albumOrderFilter)}
                className="w-full rounded-full bg-leaf text-white text-sm font-semibold py-3 px-6 shadow-lg shadow-black/20 active:scale-95 transition mb-4"
              >
                Where to find {orderLabel(albumOrderFilter)}…
              </button>
            )}
            </>
          ) : null
        ) : species === undefined ? (
          <p className="text-foreground/60 text-sm">Loading…</p>
        ) : allSpecies?.length === 0 ? (
          <EmptyState />
        ) : species.length === 0 ? (
          <p className="text-foreground/60 text-sm">No species match these filters.</p>
        ) : (
          <div className="grid grid-cols-2 gap-5">
            {species.map((s) => (
              <SpeciesCard key={s.scientificName} species={s} count={s.totalCaught} />
            ))}
          </div>
        )}

        {viewMode === "grid" && orderFilter && species && species.length > 0 && (
          <button
            type="button"
            onClick={() => handleFind()}
            className="w-full rounded-full bg-leaf text-white text-sm font-semibold py-3 px-6 shadow-lg shadow-black/20 active:scale-95 transition mb-4"
          >
            Find {orderLabel(orderFilter)} nearby
          </button>
        )}
      </div>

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

// ─── Album cards ─────────────────────────────────────────────────────────────

function CaughtAlbumCard({ species }: { species: Species }) {
  const tier = TIER_STYLES[species.rarityTier];
  return (
    <a href={`/birds/${encodeURIComponent(species.scientificName)}`} className="block rounded-2xl overflow-hidden bg-white/10 backdrop-blur-sm border border-white/30 shadow-md active:scale-95 transition-transform">
      <div className="aspect-square bg-surface-muted relative">
        {species.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={species.imageUrl} alt={species.commonName} className="w-full h-full object-cover" />
        ) : (
          <div className="flex items-center justify-center h-full text-3xl">🐦</div>
        )}
        <span className={`absolute top-1.5 left-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ring-1 ${tier.bg} ${tier.ring} ${tier.text}`}>
          ★ {tierLabel(species.rarityTier)}
        </span>
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[11px] font-medium leading-tight line-clamp-2">{species.commonName}</p>
      </div>
    </a>
  );
}

function LockedAlbumCard({ entry }: { entry: AlbumEntry }) {
  const tier = TIER_STYLES[tierFromProbability(entry.probability)];
  return (
    <a href={`/birds/${encodeURIComponent(entry.scientificName)}?from=album&tier=${tierFromProbability(entry.probability)}`} className="block rounded-2xl overflow-hidden bg-white/60 backdrop-blur-sm border border-white/80 active:scale-95 transition-transform">
      <div className="aspect-square bg-black/8 relative flex items-center justify-center">
        <LockIcon className="w-8 h-8 text-black/20" />
        <span className={`absolute top-1.5 left-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ring-1 ${tier.bg} ${tier.ring} ${tier.text}`}>
          ★ {tierLabel(tierFromProbability(entry.probability))}
        </span>
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[11px] font-medium leading-tight line-clamp-2 text-black/70">{entry.commonName}</p>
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
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white/20 backdrop-blur-2xl border border-white/40 shadow-2xl shadow-black/30 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-white">Find {orderName} nearby</h2>
            <p className="text-xs text-white/60">eBird sightings within 50 km · last 30 days</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/20 text-white text-sm font-medium py-1.5 px-4"
          >
            Close
          </button>
        </div>

        {loading && (
          <div className="h-64 w-full rounded-2xl bg-white/10 animate-pulse flex items-center justify-center">
            <p className="text-sm text-white/50">Searching nearby…</p>
          </div>
        )}

        {!loading && hotspots && hotspots.length === 0 && (
          <p className="text-sm text-white/60 text-center py-8">
            No recent sightings found in your area.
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
                      {h.speciesSeen.length > 3 ? ` +${h.speciesSeen.length - 3} more` : ""}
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
    <div className={`relative flex-1 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none rounded-xl border border-border/60 bg-background/85 backdrop-blur-sm text-sm pl-3 pr-8 py-1.5 text-foreground/80"
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground/40"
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
          : "bg-background/85 backdrop-blur-sm border-border/60 text-foreground/70"
      }`}
    >
      {label}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-border bg-surface/95 backdrop-blur-sm p-6 text-center space-y-3">
      <p className="font-medium">Your nest is empty</p>
      <p className="text-sm text-foreground/60">
        Head out, listen for a song, and tap the mic to add your first bird.
      </p>
      <Link href="/" className="inline-block rounded-full bg-leaf text-white font-medium py-2 px-5">
        Start recording
      </Link>
    </div>
  );
}
