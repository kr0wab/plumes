"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";

import {
  backfillLocations,
  type BackfillProgress,
} from "@/lib/backfillLocations";
import { BADGES, getEarned, type BadgeDef } from "@/lib/badges";
import { db } from "@/lib/db";
import { tierLabel, TIER_STYLES, TIER_ORDER } from "@/lib/rarity";
import Link from "next/link";

import { getStreak, type StreakState } from "@/lib/streaks";

const BADGE_SVGS: Partial<Record<string, string>> = {
  "first-bird": "/badges/first-feathers.svg",
  "five-species": "/badges/apprentice-birder.svg",
};

const ROOT_3 = Math.sqrt(3);

// Returns SVG points string for a pointy-top regular hexagon centered at (cx, cy)
// with circumradius r (all 6 sides equal to r).
function hexPts(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(3)},${(cy + r * Math.sin(a)).toFixed(3)}`;
  }).join(" ");
}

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
  const [streak, setStreak] = useState<StreakState | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([getEarned(), getStreak()]).then(([e, s]) => {
      if (!alive) return;
      setEarned(e);
      setStreak(s);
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
              <HexBadge key={b.id} badge={b} earned={earned.has(b.id)} />
            ))}
          </ul>
        </section>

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
    </>
  );
}

function HexBadge({ badge, earned }: { badge: BadgeDef; earned: boolean }) {
  const svgSrc = BADGE_SVGS[badge.id];

  // Pointy-top regular hexagon: all 6 sides = R
  const R = 48;
  const W = R * ROOT_3;          // ≈ 55.4 — exact width for equal sides
  const H = R * 2;               // 64
  const cx = W / 2;
  const cy = H / 2;

  // Inner hex: reduce apothem by 5px to get a uniform 5px border ring
  const outerApothem = R * ROOT_3 / 2;
  const innerR = (outerApothem - 5) * 2 / ROOT_3;

  const outer = hexPts(cx, cy, R);
  const inner = hexPts(cx, cy, innerR);
  const clipId = `hc-${badge.id}`;

  const outlineColor = "#7a4a1e";
  const contentBg = earned ? "rgba(245,158,11,0.85)" : "rgba(255,255,255,0.15)";

  return (
    <li className="flex flex-col items-center gap-2" title={badge.description}>
      <div className={earned ? "" : "opacity-35 grayscale"}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <clipPath id={clipId}>
              <polygon points={inner} />
            </clipPath>
          </defs>
          <polygon points={outer} fill={outlineColor} />
          <polygon points={inner} fill={contentBg} />
          {svgSrc ? (
            <image
              href={svgSrc}
              x={0}
              y={0}
              width={W}
              height={H}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
            />
          ) : (
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={20}
              clipPath={`url(#${clipId})`}
            >
              {badge.emoji}
            </text>
          )}
        </svg>
      </div>
      <p className="text-xs text-center font-medium leading-tight">{badge.title}</p>
    </li>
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
