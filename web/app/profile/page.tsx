"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";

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
import { BadgeDetailModal } from "@/components/BadgeDetailModal";
import { useDevMode } from "@/lib/devMode";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { getHomeLocation, setHomeLocation, type HomeLocation } from "@/lib/geo";
import { reverseGeocode } from "@/lib/reverseGeocode";

function ProfileBackdrop() {
  usePageCanvas("#173d7e");

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 pointer-events-none select-none"
      style={{
        backgroundImage: "url(/backgrounds/profile-bg.svg)",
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
  const [devMode, setDevMode] = useDevMode();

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
          <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-2">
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

        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-4">
          <header className="flex items-baseline justify-between">
            <h2 className="font-semibold">Badges</h2>
            <span className="text-xs text-white/60">
              {earned.size} / {BADGES.filter((b) => !b.hidden).length}
            </span>
          </header>
          <ul className="grid grid-cols-3 gap-5">
            {BADGES.filter((b) => !b.hidden).map((b) => (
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
          <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-4">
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

        <div className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 px-4 py-3 text-sm font-medium text-white">
          Longest streak: <span className="font-semibold">{streak?.longest ?? 0} day{(streak?.longest ?? 0) !== 1 ? "s" : ""}</span>
        </div>

        <HomeLocationCard />

        <ExportImportCard />

        <Link
          href="/credits"
          className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 px-4 py-3 text-sm font-medium text-white text-center"
        >
          Credits
        </Link>

        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 px-4 py-3 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Dev Mode</p>
              <p className="text-xs text-white/50">Shows identification panel and preview page</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={devMode}
              onClick={() => setDevMode(!devMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${devMode ? "bg-leaf" : "bg-white/30"}`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-lg transition-transform duration-200 ${devMode ? "translate-x-5" : "translate-x-0"}`}
              />
            </button>
          </label>
          {devMode && (
            <Link
              href="/preview"
              className="block text-center text-sm text-white/70 underline underline-offset-2"
            >
              Open Preview Page →
            </Link>
          )}
        </section>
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


function HomeLocationCard() {
  const [home, setHome] = useState<HomeLocation | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getHomeLocation().then(setHome);
  }, []);

  const handleSet = useCallback(async () => {
    setSaving(true);
    try {
      await new Promise<void>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const { latitude: lat, longitude: lon } = pos.coords;
            const { city, country } = await reverseGeocode(lat, lon);
            const loc: HomeLocation = { lat, lon, city, country };
            await setHomeLocation(loc);
            setHome(loc);
            resolve();
          },
          reject,
          { maximumAge: 0, timeout: 10_000 },
        );
      });
    } catch {
      // silently ignore — user denied or timed out
    } finally {
      setSaving(false);
    }
  }, []);

  if (home === undefined) return null; // still loading from IndexedDB

  const place = [home?.city, home?.country].filter(Boolean).join(", ");

  return (
    <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Home location</h2>
          {place ? (
            <p className="text-sm text-white/70 mt-0.5">{place}</p>
          ) : (
            <p className="text-sm text-white/50 mt-0.5">Defines your default album</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSet}
          disabled={saving}
          className="shrink-0 rounded-full bg-leaf text-white text-sm font-medium py-1.5 px-4 disabled:opacity-50"
        >
          {saving ? "Locating…" : home ? "Update" : "Set location"}
        </button>
      </div>
    </section>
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
    <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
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

function ExportImportCard() {
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleExport() {
    const [species, meta] = await Promise.all([
      db().species.toArray(),
      db().meta.toArray(),
    ]);
    const payload = { version: 1, exportedAt: new Date().toISOString(), species, meta };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `plumes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImport(file: File) {
    setImporting(true);
    setImportResult(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.species || !Array.isArray(data.species)) throw new Error("Invalid backup file");
      await db().species.bulkPut(data.species);
      if (data.meta && Array.isArray(data.meta)) await db().meta.bulkPut(data.meta);
      setImportResult({ ok: true, msg: `Restored ${data.species.length} species successfully.` });
    } catch (e) {
      setImportResult({ ok: false, msg: e instanceof Error ? e.message : "Import failed" });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
      <div>
        <h2 className="font-semibold">Backup &amp; Restore</h2>
        <p className="text-xs text-white/60 mt-0.5">
          Export your collection to transfer it to another browser or after installing the app.
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleExport}
          className="flex-1 rounded-full bg-white/20 border border-white/30 text-white text-sm font-medium py-2 active:scale-95 transition-transform"
        >
          Export
        </button>
        <label className="flex-1 rounded-full bg-leaf text-white text-sm font-medium py-2 text-center cursor-pointer active:scale-95 transition-transform">
          {importing ? "Importing…" : "Import"}
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImport(f); }}
          />
        </label>
      </div>
      {importResult && (
        <p className={`text-xs ${importResult.ok ? "text-emerald-300" : "text-red-300"}`}>
          {importResult.msg}
        </p>
      )}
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
    <div className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-3 text-center">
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
