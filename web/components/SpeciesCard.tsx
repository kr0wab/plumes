"use client";

import Link from "next/link";

import type { Species } from "@/lib/db";
import { TIER_STYLES, tierLabel } from "@/lib/rarity";

export function SpeciesCard({
  species,
  count,
}: {
  species: Species;
  count: number;
}) {
  const tier = TIER_STYLES[species.rarityTier];
  return (
    <Link
      href={`/birds/${encodeURIComponent(species.scientificName)}`}
      className="group block rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 overflow-hidden hover:bg-white/35 active:scale-[0.99] transition"
    >
      <div className="aspect-square bg-surface-muted relative">
        {species.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={species.imageUrl}
            alt={species.commonName}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex items-center justify-center h-full text-4xl text-foreground/40">
            🐦
          </div>
        )}
        <span
          className={`absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${tier.bg} ${tier.ring} ${tier.text}`}
        >
          ★ {tierLabel(species.rarityTier)}
        </span>
        {count > 1 && (
          <span className="absolute top-2 right-2 rounded-full bg-foreground/80 text-background text-[11px] font-medium px-2 py-0.5">
            ×{count}
          </span>
        )}
      </div>
      <div className="p-3">
        <p className="font-medium leading-tight line-clamp-2">
          {species.commonName}
        </p>
        <p className="italic text-xs text-foreground/50 line-clamp-1">
          {species.scientificName}
        </p>
      </div>
    </Link>
  );
}
