"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";

import {
  backfillLocations,
  type BackfillProgress,
} from "@/lib/backfillLocations";
import { BADGES, getEarned, getEarnedSecrets, type BadgeDef } from "@/lib/badges";
import { SECRET_BADGES } from "@/lib/nonBirds";
import { db } from "@/lib/db";
import { tierLabel, TIER_STYLES, TIER_ORDER } from "@/lib/rarity";
import Link from "next/link";
import { firebaseAuth, googleProvider } from "@/lib/firebase";
import {
  uploadLocalData,
  restoreFromCloud,
  getCloudSpeciesCount,
  type SyncProgress,
} from "@/lib/cloudSync";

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

        <CloudSyncCard />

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

// ─── Cloud Sync ───────────────────────────────────────────────────────────────

type MigrationState =
  | { kind: "idle" }
  | { kind: "checking" }
  /** Local data exists, cloud is empty → ask to upload */
  | { kind: "prompt-upload"; localCount: number }
  /** Cloud has data, local is empty → offer restore */
  | { kind: "prompt-restore"; cloudCount: number }
  /** Both sides have data → ask which to keep */
  | { kind: "prompt-conflict"; localCount: number; cloudCount: number }
  | { kind: "syncing"; progress: SyncProgress }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

function CloudSyncCard() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = loading
  const [migration, setMigration] = useState<MigrationState>({ kind: "idle" });

  // Track auth state — runs once on mount.
  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth(), (u) => {
      setUser(u);
      if (u) checkMigration(u.uid);
    });
    return unsub;
  }, []);

  async function checkMigration(uid: string) {
    setMigration({ kind: "checking" });
    try {
      const [localCount, cloudCount] = await Promise.all([
        db().species.count(),
        getCloudSpeciesCount(uid),
      ]);

      if (cloudCount === 0 && localCount === 0) {
        setMigration({ kind: "idle" });
      } else if (cloudCount === 0 && localCount > 0) {
        setMigration({ kind: "prompt-upload", localCount });
      } else if (cloudCount > 0 && localCount === 0) {
        setMigration({ kind: "prompt-restore", cloudCount });
      } else {
        // Both sides have data — only show conflict if counts differ meaningfully.
        if (Math.abs(localCount - cloudCount) > 0) {
          setMigration({ kind: "prompt-conflict", localCount, cloudCount });
        } else {
          setMigration({ kind: "idle" });
        }
      }
    } catch {
      setMigration({ kind: "idle" }); // silently ignore — non-critical
    }
  }

  async function handleSignIn() {
    try {
      await signInWithPopup(firebaseAuth(), googleProvider);
      // onAuthStateChanged fires and calls checkMigration.
    } catch (e) {
      setMigration({ kind: "error", message: e instanceof Error ? e.message : "Sign-in failed" });
    }
  }

  async function handleSignOut() {
    await signOut(firebaseAuth());
    setMigration({ kind: "idle" });
  }

  async function runUpload(uid: string) {
    setMigration({ kind: "syncing", progress: { done: 0, total: 0 } });
    try {
      await uploadLocalData(uid, (p) => setMigration({ kind: "syncing", progress: p }));
      setMigration({ kind: "done", message: "Collection backed up to cloud ✓" });
    } catch (e) {
      setMigration({ kind: "error", message: e instanceof Error ? e.message : "Upload failed" });
    }
  }

  async function runRestore(uid: string) {
    setMigration({ kind: "syncing", progress: { done: 0, total: 0 } });
    try {
      await restoreFromCloud(uid, (p) => setMigration({ kind: "syncing", progress: p }));
      setMigration({ kind: "done", message: "Collection restored from cloud ✓" });
    } catch (e) {
      setMigration({ kind: "error", message: e instanceof Error ? e.message : "Restore failed" });
    }
  }

  // Still determining auth state.
  if (user === undefined) return null;

  // ── Not signed in ──
  if (user === null) {
    return (
      <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
        <div>
          <h2 className="font-semibold">Cloud backup</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Sign in with Google to back up your collection and restore it on any device.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignIn}
          className="w-full flex items-center justify-center gap-2 rounded-full bg-white text-gray-800 text-sm font-semibold py-2.5 px-5 active:scale-95 transition-transform shadow"
        >
          {/* Google "G" icon */}
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden>
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Sign in with Google
        </button>
        {migration.kind === "error" && (
          <p className="text-xs text-red-300">{migration.message}</p>
        )}
      </section>
    );
  }

  // ── Signed in ──
  const uid = user.uid;

  return (
    <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">Cloud backup</h2>
          <p className="text-xs text-white/60 mt-0.5 truncate">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="shrink-0 rounded-full bg-white/20 border border-white/30 text-white text-xs font-medium py-1.5 px-3 active:scale-95 transition-transform"
        >
          Sign out
        </button>
      </div>

      {/* Migration prompts */}
      {migration.kind === "checking" && (
        <p className="text-xs text-white/50 animate-pulse">Checking cloud…</p>
      )}

      {migration.kind === "prompt-upload" && (
        <div className="space-y-2">
          <p className="text-sm text-white/80">
            Back up your <span className="font-semibold">{migration.localCount} species</span> to the cloud?
          </p>
          <button
            type="button"
            onClick={() => runUpload(uid)}
            className="w-full rounded-full bg-leaf text-white text-sm font-medium py-2 active:scale-95 transition-transform"
          >
            Back up now
          </button>
        </div>
      )}

      {migration.kind === "prompt-restore" && (
        <div className="space-y-2">
          <p className="text-sm text-white/80">
            Restore your <span className="font-semibold">{migration.cloudCount} species</span> from the cloud?
          </p>
          <button
            type="button"
            onClick={() => runRestore(uid)}
            className="w-full rounded-full bg-leaf text-white text-sm font-medium py-2 active:scale-95 transition-transform"
          >
            Restore now
          </button>
        </div>
      )}

      {migration.kind === "prompt-conflict" && (
        <div className="space-y-2">
          <p className="text-sm text-white/80">
            This device has <span className="font-semibold">{migration.localCount}</span> species locally; cloud has <span className="font-semibold">{migration.cloudCount}</span>.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => runUpload(uid)}
              className="flex-1 rounded-full bg-white/20 border border-white/30 text-white text-xs font-medium py-2 active:scale-95 transition-transform"
            >
              Upload local → cloud
            </button>
            <button
              type="button"
              onClick={() => runRestore(uid)}
              className="flex-1 rounded-full bg-leaf text-white text-xs font-medium py-2 active:scale-95 transition-transform"
            >
              Restore cloud → device
            </button>
          </div>
        </div>
      )}

      {migration.kind === "syncing" && (
        <div className="space-y-1.5">
          <p className="text-xs text-white/60">
            {migration.progress.total > 0
              ? `${migration.progress.done} / ${migration.progress.total}`
              : "Preparing…"}
          </p>
          <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-leaf transition-[width] duration-300"
              style={{
                width: migration.progress.total > 0
                  ? `${(migration.progress.done / migration.progress.total) * 100}%`
                  : "0%",
              }}
            />
          </div>
        </div>
      )}

      {migration.kind === "done" && (
        <p className="text-xs text-emerald-300">{migration.message}</p>
      )}

      {migration.kind === "error" && (
        <p className="text-xs text-red-300">{migration.message}</p>
      )}

      {migration.kind === "idle" && (
        <p className="text-xs text-white/40">Syncing automatically after each recording.</p>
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
