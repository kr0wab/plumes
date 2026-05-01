"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";

import {
  backfillLocations,
  type BackfillProgress,
} from "@/lib/backfillLocations";
import { BADGES, getEarned, getEarnedSecrets, type BadgeDef } from "@/lib/badges";
import { SECRET_BADGES } from "@/lib/nonBirds";
import { db } from "@/lib/db";
import { tierLabel, TIER_STYLES, TIER_ORDER } from "@/lib/rarity";
import Link from "next/link";

import { getStreak, type StreakState } from "@/lib/streaks";
import { HexBadge } from "@/components/HexBadge";

function ProfileBackdrop() {
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--page-canvas", "#173d7e");
    return () => { root.style.removeProperty("--page-canvas"); };
  }, []);

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 pointer-events-none select-none"
      style={{
        backgroundImage: "url(/profile-bg.svg)",
        backgroundSize: "100% auto",
        backgroundRepeat: "repeat-y",
      }}
    />
  );
}

export default function ProfilePage() {
  const sightings = useLiveQuery(() => db().sightings.toArray(), []);
  const species = useLiveQuery(() => db().species.toArray(), []);
  const [earned, setEarned] = useState<Set<string>>(new Set());
  const [earnedSecrets, setEarnedSecrets] = useState<Set<string>>(new Set());
  const [streak, setStreak] = useState<StreakState | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<{ badge: BadgeDef; earned: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([getEarned(), getEarnedSecrets(), getStreak()]).then(([e, s, st]) => {
      if (!alive) return;
      setEarned(e);
      setEarnedSecrets(s);
      setStreak(st);
    });
    return () => {
      alive = false;
    };
  }, [sightings, species]);

  const tierCounts = TIER_ORDER.map((tier) => ({
    tier,
    count: species?.filter((s) => s.rarityTier === tier).length ?? 0,
  })).filter((x) => x.count > 0);

  return (
    <>
      <ProfileBackdrop />
      <div className="relative z-10 px-5 max-w-md mx-auto w-full flex-1 flex flex-col gap-4 text-white">
        <section className="grid grid-cols-3 gap-3">
          <Stat label="Sightings" value={sightings?.length ?? 0} />
          <Stat label="Species" value={species?.length ?? 0} />
          <Stat label="Streak" value={streak?.current ?? 0} suffix="d" />
        </section>

        {tierCounts.length > 0 && (
          <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-2">
            <h2 className="font-semibold">By rarity</h2>
            <ul className="flex flex-wrap gap-2">
              {tierCounts.map(({ tier, count }) => {
                const styles = TIER_STYLES[tier];
                return (
                  <li
                    key={tier}
                    className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ring-1 ${styles.bg} ${styles.ring} ${styles.text}`}
                  >
                    ★ {tierLabel(tier)} <span className="font-mono">×{count}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {sightings && <LocationBackfillCard sightings={sightings} />}

        <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-4">
          <header className="flex items-baseline justify-between">
            <h2 className="font-semibold">Badges</h2>
            <span className="text-xs text-white/60">
              {earned.size} / {BADGES.length}
            </span>
          </header>
          <ul className="grid grid-cols-3 gap-5">
            {BADGES.map((b) => (
              <HexBadge
                key={b.id}
                badge={b}
                earned={earned.has(b.id)}
                onClick={() => setSelectedBadge({ badge: b, earned: earned.has(b.id) })}
              />
            ))}
          </ul>
        </section>

        {earnedSecrets.size > 0 && (
          <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-4">
            <header className="flex items-baseline justify-between">
              <h2 className="font-semibold">Secret Finds</h2>
              <span className="text-xs text-white/60">
                {earnedSecrets.size} / {SECRET_BADGES.length}
              </span>
            </header>
            <ul className="grid grid-cols-3 gap-5">
              {SECRET_BADGES.filter((b) => earnedSecrets.has(b.id)).map((b) => (
                <HexBadge
                  key={b.id}
                  badge={b}
                  earned
                  idPrefix="secret"
                  onClick={() => setSelectedBadge({ badge: b, earned: true })}
                />
              ))}
            </ul>
          </section>
        )}

        {streak && streak.longest > 0 && (
          <p className="text-sm text-white/90">
            Longest streak: <span className="font-mono">{streak.longest}</span>{" "}
            days
          </p>
        )}

        <Link
          href="/credits"
          className="text-xs text-white/80 hover:text-white transition mt-auto pb-2"
        >
          Credits
        </Link>
      </div>

      {selectedBadge && (
        <BadgeDetailModal
          badge={selectedBadge.badge}
          earned={selectedBadge.earned}
          onClose={() => setSelectedBadge(null)}
        />
      )}
    </>
  );
}


function LocationBackfillCard({
  sightings,
}: {
  sightings: import("@/lib/db").Sighting[];
}) {
  const candidates = sightings.filter(
    (s) => s.lat != null && s.lon != null && !s.city && !s.country,
  ).length;

  const [progress, setProgress] = useState<BackfillProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = progress !== null && progress.done < progress.total;

  const start = useCallback(async () => {
    setError(null);
    try {
      await backfillLocations(setProgress);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backfill failed");
    }
  }, []);

  if (candidates === 0 && !running) return null;

  return (
    <section className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-4 space-y-3">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Location backfill</h2>
        <span className="text-xs text-white/60 shrink-0">
          {candidates} missing
        </span>
      </header>
      {!progress && !running && (
        <>
          <p className="text-sm text-white/70">
            Older sightings only have raw coordinates. Look up city &amp;
            country for them now? Uses{" "}
            <a
              href="https://nominatim.openstreetmap.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              OpenStreetMap Nominatim
            </a>
            .
          </p>
          <button
            type="button"
            onClick={start}
            className="rounded-full bg-leaf text-white font-medium py-2 px-5"
          >
            Look up city &amp; country
          </button>
        </>
      )}
      {progress && (
        <>
          <p className="text-sm">
            {running ? (
              <>
                Looking up <span className="font-mono">{progress.done}</span> /{" "}
                <span className="font-mono">{progress.total}</span>
                {progress.lastResolved && (
                  <span className="text-white/60">
                    {" "}
                    · last: {progress.lastResolved}
                  </span>
                )}
              </>
            ) : (
              <>Done — resolved {progress.done} of {progress.total}.</>
            )}
          </p>
          <div className="h-2 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-leaf transition-[width] duration-300"
              style={{
                width: `${
                  progress.total > 0
                    ? (progress.done / progress.total) * 100
                    : 100
                }%`,
              }}
            />
          </div>
        </>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </section>
  );
}

function BadgeDetailModal({
  badge,
  earned,
  onClose,
}: {
  badge: BadgeDef;
  earned: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white/20 backdrop-blur-2xl border border-white/40 shadow-2xl shadow-black/30 p-8 flex flex-col items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <ul className={earned ? "" : "opacity-40 grayscale"}>
          <HexBadge badge={badge} earned={earned} R={64} idPrefix="detail" showTitle={false} />
        </ul>
        <div className="text-center space-y-1.5">
          <h2 className="text-xl font-semibold text-white">{badge.title}</h2>
          <p className="text-sm text-white/70">{badge.description}</p>
          {!earned && (
            <p className="text-xs text-white/40 uppercase tracking-widest pt-1">Locked</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-1 rounded-full bg-white/20 text-white text-sm font-medium py-2 px-6"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  suffix,
}: {
  label: string;
  value: number;
  suffix?: string;
}) {
  return (
    <div className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-3 text-center">
      <div className="text-2xl font-semibold tabular-nums">
        {value}
        {suffix}
      </div>
      <div className="text-xs uppercase tracking-wide text-white/60">
        {label}
      </div>
    </div>
  );
}
