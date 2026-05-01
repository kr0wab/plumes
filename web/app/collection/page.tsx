"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";

import { SpeciesCard } from "@/components/SpeciesCard";
import { db } from "@/lib/db";
import { compareTier } from "@/lib/rarity";

export default function CollectionPage() {
  const species = useLiveQuery(async () => {
    const rows = await db().species.toArray();
    return rows.sort((a, b) => {
      const r = compareTier(b.rarityTier, a.rarityTier); // rarer first
      return r !== 0 ? r : a.commonName.localeCompare(b.commonName);
    });
  }, []);

  return (
    <div className="relative flex-1 overflow-hidden">
      {/* Pheasant: full-width on mobile (capped at max-w-md on larger
          screens, matching the card column). Anchored to the top of the
          page so its head is the first thing the user sees; its long tail
          extends down behind the card grid. The image scrolls with the
          page, so as the user scrolls past the head/body they "follow"
          the tail downward. */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 z-0 flex justify-center pointer-events-none select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/golden-pheasant.svg"
          alt=""
          className="w-full max-w-md h-auto block"
        />
      </div>

      <div className="relative z-10 max-w-md mx-auto w-full px-5 flex flex-col gap-4">
        {/* Top offset so the bird's head & upper body are visible above
            the page header before any cards begin. */}
        <div aria-hidden className="h-[42vh] sm:h-80" />

        <header className="flex items-baseline justify-between rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm px-4 py-2">
          <h1 className="text-2xl font-semibold tracking-tight">Collection</h1>
          <span className="text-sm text-foreground/60">
            {species?.length ?? 0} species
          </span>
        </header>

        {species === undefined ? (
          <p className="text-foreground/60 text-sm">Loading…</p>
        ) : species.length === 0 ? (
          <EmptyState />
        ) : (
          /* gap-5 leaves a slim vertical channel down the middle so the
             tail peeks through between the two card columns. */
          <div className="grid grid-cols-2 gap-5">
            {species.map((s) => (
              <SpeciesCard
                key={s.scientificName}
                species={s}
                count={s.totalCaught}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-border bg-surface/95 backdrop-blur-sm p-6 text-center space-y-3">
      <p className="font-medium">Your nest is empty</p>
      <p className="text-sm text-foreground/60">
        Head out, listen for a song, and tap the mic to add your first bird.
      </p>
      <Link
        href="/"
        className="inline-block rounded-full bg-leaf text-white font-medium py-2 px-5"
      >
        Start recording
      </Link>
    </div>
  );
}
