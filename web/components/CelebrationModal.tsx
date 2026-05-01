"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";

import { TIER_STYLES, tierLabel } from "@/lib/rarity";
import type { RarityTier } from "@/lib/db";
import type { BadgeDef } from "@/lib/badges";

export interface CaughtBird {
  scientificName: string;
  commonName: string;
  rarityTier: RarityTier;
  isNewSpecies: boolean;
}

export interface CelebrationData {
  caught: CaughtBird[];
  newBadges: BadgeDef[];
}

interface Props {
  data: CelebrationData | null;
  onClose: () => void;
}

export function CelebrationModal({ data, onClose }: Props) {
  return (
    <AnimatePresence>
      {data && data.caught.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="w-full max-w-md rounded-3xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <Header caught={data.caught} />

            <ul className="space-y-2">
              {data.caught.map((c) => (
                <CaughtRow key={c.scientificName} bird={c} />
              ))}
            </ul>

            {data.newBadges.length > 0 && (
              <div className="rounded-2xl bg-white/15 dark:bg-white/5 border border-white/30 p-4">
                <p className="text-xs uppercase tracking-wide text-foreground/60 mb-2">
                  New badges
                </p>
                <ul className="space-y-2">
                  {data.newBadges.map((b) => (
                    <li key={b.id} className="flex items-start gap-2">
                      <span className="text-2xl" aria-hidden>
                        {b.emoji}
                      </span>
                      <div>
                        <p className="font-medium leading-tight">{b.title}</p>
                        <p className="text-sm text-foreground/60">
                          {b.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Actions caught={data.caught} onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Header({ caught }: { caught: CaughtBird[] }) {
  if (caught.length > 1) {
    const newCount = caught.filter((c) => c.isNewSpecies).length;
    return (
      <div className="text-center space-y-1">
        <p className="text-5xl">🎉</p>
        <h2 className="text-2xl font-semibold">
          Caught {caught.length} birds!
        </h2>
        {newCount > 0 && (
          <p className="text-sm text-foreground/70">
            {newCount} new to your collection
          </p>
        )}
      </div>
    );
  }
  const only = caught[0];
  return (
    <div className="text-center space-y-1">
      <p className="text-5xl">{only.isNewSpecies ? "✨" : "🎉"}</p>
      <h2 className="text-2xl font-semibold">
        {only.isNewSpecies ? "New species!" : "Caught again!"}
      </h2>
      <p className="text-foreground/70">{only.commonName}</p>
      <p className="italic text-sm text-foreground/50">
        {only.scientificName}
      </p>
    </div>
  );
}

function CaughtRow({ bird }: { bird: CaughtBird }) {
  const styles = TIER_STYLES[bird.rarityTier];
  return (
    <li className="flex items-center gap-3 rounded-xl bg-white/15 dark:bg-white/5 border border-white/30 p-3">
      <span className="text-2xl" aria-hidden>
        {bird.isNewSpecies ? "✨" : "🎉"}
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-medium leading-tight truncate">{bird.commonName}</p>
        <p className="italic text-xs text-foreground/55 truncate">
          {bird.scientificName}
        </p>
      </div>
      <span
        className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${styles.bg} ${styles.ring} ${styles.text}`}
      >
        ★ {tierLabel(bird.rarityTier)}
      </span>
    </li>
  );
}

function Actions({
  caught,
  onClose,
}: {
  caught: CaughtBird[];
  onClose: () => void;
}) {
  if (caught.length === 1) {
    const only = caught[0];
    return (
      <div className="flex gap-2">
        <Link
          href={`/birds/${encodeURIComponent(only.scientificName)}`}
          className="flex-1 rounded-full bg-leaf text-white font-medium py-3 text-center"
          onClick={onClose}
        >
          See bird
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-surface-muted text-foreground/80 font-medium px-5"
        >
          Keep birding
        </button>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <Link
        href="/collection"
        className="flex-1 rounded-full bg-leaf text-white font-medium py-3 text-center"
        onClick={onClose}
      >
        See collection
      </Link>
      <button
        type="button"
        onClick={onClose}
        className="rounded-full bg-surface-muted text-foreground/80 font-medium px-5"
      >
        Keep birding
      </button>
    </div>
  );
}
