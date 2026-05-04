"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { SpeciesCard } from "@/components/SpeciesCard";
import { db, type Species } from "@/lib/db";
import { backfillTaxonomy } from "@/lib/taxonomyBackfill";
import { TIER_ORDER, compareTier, tierLabel } from "@/lib/rarity";
import { orderLabel } from "@/lib/taxonomy";
import type { RarityTier } from "@/lib/db";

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

export default function CollectionPage() {
  const [sort, setSort] = useState<SortKey>("rarity");
  const [rarityFilter, setRarityFilter] = useState<RarityTier | null>(null);
  const [orderFilter, setOrderFilter] = useState<string | null>(null);
  const allSpecies = useLiveQuery(() => db().species.toArray(), []);

  // Backfill taxonomy for species that don't have an order yet.
  useEffect(() => {
    backfillTaxonomy();
  }, []);

  const orders = useMemo(() => {
    if (!allSpecies) return [];
    const set = new Set(allSpecies.map((s) => s.order).filter(Boolean) as string[]);
    return Array.from(set).sort();
  }, [allSpecies]);

  const species = useMemo(() => {
    if (!allSpecies) return undefined;
    let filtered = allSpecies;
    if (rarityFilter) filtered = filtered.filter((s) => s.rarityTier === rarityFilter);
    if (orderFilter) filtered = filtered.filter((s) => s.order === orderFilter);
    return sortSpecies(filtered, sort);
  }, [allSpecies, rarityFilter, orderFilter, sort]);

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
        <img src="/golden-pheasant.svg" alt="" className="w-full max-w-md h-auto block" />
      </div>

      <div className="relative z-10 max-w-md mx-auto w-full px-5 flex flex-col gap-4">
        <div aria-hidden className="h-[42vh] sm:h-80" />

        <header className="flex items-baseline justify-between rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm px-4 py-2">
          <h1 className="text-2xl font-semibold tracking-tight">Collection</h1>
          <span className="text-sm text-foreground/60">
            {species?.length ?? 0}{allSpecies && species?.length !== allSpecies.length ? ` / ${allSpecies.length}` : ""} species
          </span>
        </header>

        {/* Filters */}
        {allSpecies && allSpecies.length > 0 && (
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

            {/* Order + Sort row */}
            <div className="flex gap-2">
              {orders.length > 1 && (
                <select
                  value={orderFilter ?? ""}
                  onChange={(e) => setOrderFilter(e.target.value || null)}
                  className="flex-1 rounded-xl border border-border/60 bg-background/85 backdrop-blur-sm text-sm px-3 py-1.5 text-foreground/80"
                >
                  <option value="">All orders</option>
                  {orders.map((o) => (
                    <option key={o} value={o}>{orderLabel(o)}</option>
                  ))}
                </select>
              )}
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="flex-1 rounded-xl border border-border/60 bg-background/85 backdrop-blur-sm text-sm px-3 py-1.5 text-foreground/80"
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>{SORT_LABELS[k]}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {species === undefined ? (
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
      </div>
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
