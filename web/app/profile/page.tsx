"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteUser,
  reauthenticateWithPopup,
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
import { TIER_STYLES, TIER_ORDER } from "@/lib/rarity";
import { useTierLabel } from "@/lib/i18nText";
import Link from "next/link";
import { firebaseAuth, googleProvider } from "@/lib/firebase";
import { EmailSignIn } from "@/components/EmailSignIn";
import { LanguagePicker } from "@/components/LanguagePicker";
import { reconcileLocaleOnSignIn } from "@/lib/locale";
import { reconcileLocalOwner } from "@/lib/localOwner";
import { useRouter } from "next/navigation";
import { PROFILE_UPDATED_EVENT } from "@/lib/emailLink";
import { clearPendingFollow, getPendingFollow } from "@/lib/pendingFollow";
import {
  uploadLocalData,
  restoreFromCloud,
  getCloudSpeciesCount,
  getFollowing,
  writeUserProfile,
  publishWeeklyScore,
  fetchWeeklyRareLeaderboard,
  deleteUserData,
  type SyncProgress,
  type LeaderboardEntry,
} from "@/lib/cloudSync";

import { getStreak, type StreakState } from "@/lib/streaks";
import { HexBadge } from "@/components/HexBadge";
import { ShareIcon, SignOutIcon } from "@/components/Icons";
import { BadgeDetailModal } from "@/components/BadgeDetailModal";
import { useDevMode, useDevUnlocked } from "@/lib/devMode";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { getHomeLocation, setHomeLocation, countryFlag, geoErrorKind, type HomeLocation, type GeoErrorKind } from "@/lib/geo";
import { reverseGeocode } from "@/lib/reverseGeocode";
import { glassCard } from "@/lib/ui";

function ProgressBar({ value, total, heightClass = "h-2" }: { value: number; total: number; heightClass?: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div className={`${heightClass} bg-white/20 rounded-full overflow-hidden`}>
      <div
        className="h-full bg-leaf transition-[width] duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function ProfileBackdrop() {
  usePageCanvas("#E9E7EC");

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 flex justify-center pointer-events-none select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/backgrounds/flamenco.svg"
        alt=""
        className="w-full max-w-md h-full object-cover object-top block"
      />
    </div>
  );
}

export default function ProfilePage() {
  const t = useTranslations("Profile");
  const tierLabel = useTierLabel();
  const sightings = useLiveQuery(() => db().sightings.toArray(), []);
  const species = useLiveQuery(() => db().species.toArray(), []);
  const [earned, setEarned] = useState<Set<string>>(new Set());
  const [earnedSecrets, setEarnedSecrets] = useState<Set<string>>(new Set());
  const [streak, setStreak] = useState<StreakState | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<{ badge: BadgeDef; earned: boolean } | null>(null);
  const [devMode, setDevMode] = useDevMode();
  const [devUnlocked, unlockDev] = useDevUnlocked();
  const devTaps = useRef(0);
  const [user, setUser] = useState<User | null | undefined>(undefined);

  // Single auth subscription shared by all child sections.
  useEffect(() => onAuthStateChanged(firebaseAuth(), setUser), []);

  // Bumped when the signed-in user's profile changes in place (e.g. the
  // display name chosen at email sign-in), which onAuthStateChanged misses.
  const [profileVersion, setProfileVersion] = useState(0);
  useEffect(() => {
    const bump = () => setProfileVersion((v) => v + 1);
    window.addEventListener(PROFILE_UPDATED_EVENT, bump);
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, bump);
  }, []);

  // Came here from "Sign in to follow" on someone's profile: once signed in,
  // go back there (that page completes the follow). The short delay
  // lets an email sign-in apply the chosen display name first — a profile
  // update restarts it.
  const router = useRouter();
  useEffect(() => {
    if (!user) return;
    const target = getPendingFollow();
    if (!target) return;
    if (target === user.uid) {
      clearPendingFollow();
      return;
    }
    const id = window.setTimeout(() => router.push(`/users/${target}`), 800);
    return () => window.clearTimeout(id);
  }, [user, profileVersion, router]);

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
        <div aria-hidden className="h-[34vh] sm:h-64" />
        <CloudSyncCard user={user} profileVersion={profileVersion} />

        <section className="grid grid-cols-3 gap-3">
          <Stat label={t("stats.sightings")} value={sightings?.length ?? 0} />
          <Stat label={t("stats.species")} value={species?.length ?? 0} />
          <Stat label={t("stats.streak")} value={streak?.current ?? 0} suffix={t("stats.daySuffix")} />
        </section>

        <section className="grid grid-cols-2 gap-3">
          <WeeklyLeaderboardSection user={user} />
          <FriendsSection user={user} />
        </section>

        {tierCounts.length > 0 && (
          <section className={`${glassCard} p-4 space-y-2`}>
            <h2 className="font-semibold">{t("byRarity")}</h2>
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

        <section className={`${glassCard} p-4 space-y-4`}>
          <header className="flex items-baseline justify-between">
            <h2 className="font-semibold">{t("badges")}</h2>
            <span className="text-sm text-white/60">
              {earned.size} / {BADGES.filter((b) => !b.hidden).length}
            </span>
          </header>
          <ul className="grid grid-cols-3 gap-5">
            {BADGES.filter((b) => !b.hidden).map((b) => (
              <HexBadge
                key={b.id}
                badge={b}
                earned={earned.has(b.id)}
                titleSize="text-sm"
                onClick={() => setSelectedBadge({ badge: b, earned: earned.has(b.id) })}
              />
            ))}
          </ul>
        </section>

        {earnedSecrets.size > 0 && (
          <section className={`${glassCard} p-4 space-y-4`}>
            <header className="flex items-baseline justify-between">
              <h2 className="font-semibold">{t("secretFinds")}</h2>
              <span className="text-sm text-white/60">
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
                  titleSize="text-sm"
                  onClick={() => setSelectedBadge({ badge: b, earned: true })}
                />
              ))}
            </ul>
          </section>
        )}

        <div className={`${glassCard} px-4 py-3 text-sm font-medium text-white`}>
          {t.rich("longestStreak", {
            count: streak?.longest ?? 0,
            strong: (chunks) => <span className="font-semibold">{chunks}</span>,
          })}
        </div>

        <LanguagePicker />

        {devUnlocked && (
        <section className={`${glassCard} px-4 py-3 space-y-3`}>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">{t("devMode.title")}</p>
              <p className="text-sm text-white/50">{t("devMode.description")}</p>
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
              {t("devMode.openPreview")}
            </Link>
          )}
        </section>
        )}

        <section className={`${glassCard} flex flex-col divide-y divide-white/10 overflow-hidden`}>
          {user && <SignOutButton />}

          <ExportDataButton />

          <Link
            href="/credits"
            className="px-4 py-3 text-sm font-medium text-white text-center"
          >
            {t("credits")}
          </Link>

          <Link
            href="/privacy"
            className="px-4 py-3 text-sm font-medium text-white text-center"
          >
            {t("privacyPolicy")}
          </Link>

          <DeleteAccountSection user={user ?? null} />
        </section>

        {/* Tapping the app name 7 times reveals the dev-mode toggle. */}
        <p
          className="text-center text-xs text-black/70 select-none py-1"
          onClick={() => {
            if (devUnlocked) return;
            devTaps.current += 1;
            if (devTaps.current >= 7) unlockDev();
          }}
        >
          Plumes v{process.env.NEXT_PUBLIC_APP_VERSION}
        </p>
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


// ─── Delete account ───────────────────────────────────────────────────────────

// ─── Export data ──────────────────────────────────────────────────────────────

function SignOutButton() {
  const t = useTranslations("Profile");
  async function handleSignOut() {
    const uid = firebaseAuth().currentUser?.uid;
    if (uid) localStorage.removeItem(`plumes-sync-dismissed:${uid}`);
    await signOut(firebaseAuth());
  }
  return (
    <button
      type="button"
      onClick={handleSignOut}
      className="px-4 py-3 text-sm font-medium text-white flex items-center justify-center gap-2"
    >
      <SignOutIcon className="w-4 h-4" />
      {t("signOut")}
    </button>
  );
}

function ExportDataButton() {
  const t = useTranslations("Profile");
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    setBusy(true);
    try {
      const [sightings, species, meta] = await Promise.all([
        db().sightings.toArray(),
        db().species.toArray(),
        db().meta.toArray(),
      ]);

      // Strip audio blobs — they can't be JSON-serialised and are large.
      const exportData = {
        exportedAt: new Date().toISOString(),
        sightings: sightings.map(({ audioBlob: _audioBlob, ...rest }) => rest),
        species,
        meta,
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `plumes-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={busy}
      className="px-4 py-3 text-sm font-medium text-white text-center w-full disabled:opacity-50"
    >
      {busy ? t("export.preparing") : t("export.button")}
    </button>
  );
}

/** Firebase treats a sign-in as recent for about 5 minutes; stay under it. */
const RECENT_SIGN_IN_MS = 4 * 60 * 1000;

function DeleteAccountSection({ user }: { user: User | null }) {
  const t = useTranslations("Profile");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Not signed in — nothing to delete.
  if (!user) return null;

  async function handleDelete() {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      // Firebase refuses to delete an account without a recent sign-in. Check
      // that first, before anything is deleted: otherwise the data would be
      // gone while the account survives. Google users re-confirm in a popup;
      // email-link users are asked to sign in again.
      const lastSignIn = Date.parse(user.metadata.lastSignInTime ?? "");
      if (!(Date.now() - lastSignIn < RECENT_SIGN_IN_MS)) {
        if (!user.providerData.some((p) => p.providerId === "google.com")) {
          throw Object.assign(new Error("stale sign-in"), { code: "auth/requires-recent-login" });
        }
        await reauthenticateWithPopup(user, googleProvider);
      }
      // Cloud data first, while security rules still let this user delete it,
      // then the account, then this device's copy (kept if anything failed).
      await deleteUserData(user.uid);
      await deleteUser(user);
      await db().sightings.clear();
      await db().species.clear();
      await db().meta.clear();
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "auth/requires-recent-login") {
        setError(t("deleteAccount.recentLogin"));
      } else {
        setError(t("deleteAccount.failed"));
      }
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="px-4 py-3 flex flex-col gap-3">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="text-sm font-medium text-red-400 text-center w-full"
        >
          {t("deleteAccount.button")}
        </button>
      ) : (
        <>
          <p className="text-sm text-white text-center">
            {t("deleteAccount.confirm")}
          </p>
          {error && <p className="text-sm text-red-400 text-center">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setConfirming(false); setError(null); }}
              disabled={busy}
              className="flex-1 rounded-full bg-white/20 text-white text-sm font-medium py-2.5 disabled:opacity-50"
            >
              {t("deleteAccount.cancel")}
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy}
              className="flex-1 rounded-full bg-red-500 text-white text-sm font-semibold py-2.5 disabled:opacity-50"
            >
              {busy ? t("deleteAccount.deleting") : t("deleteAccount.yes")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Home location row — rendered inside the CloudSyncCard when signed in. */
function HomeLocationInline() {
  const t = useTranslations("Profile");
  const [home, setHome] = useState<HomeLocation | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [geoError, setGeoError] = useState<GeoErrorKind | null>(null);

  useEffect(() => {
    getHomeLocation().then(setHome);
  }, []);

  const handleSet = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("unsupported");
      return;
    }
    setSaving(true);
    setGeoError(null);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 0, timeout: 10_000 });
      });
      const { latitude: lat, longitude: lon } = pos.coords;
      const { city, country, countryCode } = await reverseGeocode(lat, lon);
      const loc: HomeLocation = { lat, lon, city, country, countryCode: countryCode ?? null };
      await setHomeLocation(loc);
      setHome(loc);
    } catch (err) {
      // Surface the reason (denied / OS location off / timeout) instead of failing silently.
      setGeoError(geoErrorKind(err as GeolocationPositionError));
    } finally {
      setSaving(false);
    }
  }, []);

  if (home === undefined) return null;

  const place = [home?.city, home?.country].filter(Boolean).join(", ");
  const flag = countryFlag(home?.countryCode);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-white">{t("home.title")}</p>
          {place ? (
            <p className="text-sm text-white/60 mt-0.5">
              {place}
              {flag && <span className="ml-1">{flag}</span>}
            </p>
          ) : (
            <p className="text-sm text-white/40 mt-0.5">{t("home.hint")}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSet}
          disabled={saving}
          className="shrink-0 rounded-full bg-white/20 border border-white/30 text-white text-sm font-medium py-1.5 px-3 disabled:opacity-50 active:scale-95 transition-transform"
        >
          {saving ? t("home.locating") : home ? t("home.update") : t("home.set")}
        </button>
      </div>
      {geoError && (
        <p className="text-sm text-amber-200/90 leading-snug">{t(`geoHelp.${geoError}`)}</p>
      )}
    </div>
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

  const t = useTranslations("Profile");
  const [progress, setProgress] = useState<BackfillProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = progress !== null && progress.done < progress.total;

  const start = useCallback(async () => {
    setError(null);
    try {
      await backfillLocations(setProgress);
    } catch (err) {
      console.error("Location backfill failed", err);
      setError(t("backfill.failed"));
    }
  }, [t]);

  if (candidates === 0 && !running) return null;

  return (
    <section className={`${glassCard} p-4 space-y-3`}>
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t("backfill.title")}</h2>
        <span className="text-sm text-white/60 shrink-0">
          {t("backfill.missing", { count: candidates })}
        </span>
      </header>
      {!progress && !running && (
        <>
          <p className="text-sm text-white/70">
            {t.rich("backfill.intro", {
              link: (chunks) => (
                <a
                  href="https://nominatim.openstreetmap.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {chunks}
                </a>
              ),
            })}
          </p>
          <button
            type="button"
            onClick={start}
            className="rounded-full bg-leaf text-white font-medium py-2 px-5"
          >
            {t("backfill.button")}
          </button>
        </>
      )}
      {progress && (
        <>
          <p className="text-sm">
            {running ? (
              <>
                {t.rich("backfill.progress", {
                  done: progress.done,
                  total: progress.total,
                  num: (chunks) => <span className="font-mono">{chunks}</span>,
                })}
                {progress.lastResolved && (
                  <span className="text-white/60">
                    {" "}
                    · {t("backfill.last", { place: progress.lastResolved })}
                  </span>
                )}
              </>
            ) : (
              <>{t("backfill.done", { done: progress.done, total: progress.total })}</>
            )}
          </p>
          <ProgressBar value={progress.done} total={progress.total} />
        </>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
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
  | { kind: "done"; message: SyncMessage }
  | { kind: "error"; message: SyncMessage };

/** Keys under "Profile.sync" for the card's result messages. */
type SyncMessage = "backedUp" | "restored" | "signInFailed" | "uploadFailed" | "restoreFailed";

function CloudSyncCard({
  user,
  profileVersion,
}: {
  user: User | null | undefined;
  profileVersion: number;
}) {
  const t = useTranslations("Profile");
  const tAuth = useTranslations("Auth");
  const [migration, setMigration] = useState<MigrationState>({ kind: "idle" });
  const router = useRouter();

  async function checkMigration(uid: string) {
    // If the user dismissed the prompt on this device, don't re-show it.
    if (localStorage.getItem(`plumes-sync-dismissed:${uid}`)) {
      setMigration({ kind: "idle" });
      return;
    }

    setMigration({ kind: "checking" });
    try {
      // Birds left on this device by a different account are cleared first, so
      // they are never offered for upload to this one.
      await reconcileLocalOwner(uid);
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
        // Both sides have data. saveSighting() auto-mirrors every new record
        // to Firestore as fire-and-forget, so local > cloud by a small amount
        // is almost always a transient sync delay — not a real conflict.
        // Only flag if the cloud has *meaningfully more* than local (another
        // device has data we don't), with a small tolerance.
        if (cloudCount > localCount + 2) {
          setMigration({ kind: "prompt-conflict", localCount, cloudCount });
        } else {
          setMigration({ kind: "idle" });
        }
      }
    } catch {
      setMigration({ kind: "idle" }); // silently ignore — non-critical
    }
  }

  // Run migration check whenever auth state settles.
  useEffect(() => {
    if (!user) return;
    // checkMigration sets an intentional "checking" loading state on mount;
    // the synchronous set is the desired UX here, not a cascading-render bug.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    checkMigration(user.uid);
    // A new device adopts the language saved on the account.
    reconcileLocaleOnSignIn(user.uid).then((changed) => {
      if (changed) router.refresh();
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  // Write public profile so /users/{uid} exists for sharing — on sign-in and
  // again when the profile changes (e.g. the name set at email sign-in).
  useEffect(() => {
    if (!user) return;
    reconcileLocalOwner(user.uid)
      .then(() => Promise.all([db().species.count(), db().sightings.count()]))
      .then(([totalSpecies, totalSightings]) => {
      writeUserProfile(user.uid, {
        displayName: user.displayName,
        photoURL: user.photoURL,
        totalSpecies,
        totalSightings,
      }).catch(() => {});
    });
    publishWeeklyScore(user.uid).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, profileVersion]);

  function dismiss(uid: string) {
    localStorage.setItem(`plumes-sync-dismissed:${uid}`, "1");
    setMigration({ kind: "idle" });
  }

  async function handleSignIn() {
    try {
      await signInWithPopup(firebaseAuth(), googleProvider);
      // onAuthStateChanged fires and calls checkMigration.
    } catch (e) {
      console.error("Google sign-in failed", e);
      setMigration({ kind: "error", message: "signInFailed" });
    }
  }

  async function runUpload(uid: string) {
    setMigration({ kind: "syncing", progress: { done: 0, total: 0 } });
    try {
      await uploadLocalData(uid, (p) => setMigration({ kind: "syncing", progress: p }));
      setMigration({ kind: "done", message: "backedUp" });
    } catch (e) {
      console.error("Cloud upload failed", e);
      setMigration({ kind: "error", message: "uploadFailed" });
    }
  }

  async function runRestore(uid: string) {
    setMigration({ kind: "syncing", progress: { done: 0, total: 0 } });
    try {
      await restoreFromCloud(uid, (p) => setMigration({ kind: "syncing", progress: p }));
      setMigration({ kind: "done", message: "restored" });
    } catch (e) {
      console.error("Cloud restore failed", e);
      setMigration({ kind: "error", message: "restoreFailed" });
    }
  }

  // Still determining auth state.
  if (user === undefined) return null;

  // ── Not signed in ──
  if (user === null) {
    return (
      <section className={`${glassCard} p-4 space-y-3`}>
        <div>
          <h2 className="font-semibold">{tAuth("createAccount")}</h2>
          <p className="text-sm text-white/60 mt-0.5">
            {tAuth("createAccountHint")}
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
          {tAuth("signInWithGoogle")}
        </button>
        <div className="flex items-center gap-3 text-sm text-white/50" aria-hidden>
          <span className="h-px flex-1 bg-white/20" />
          {tAuth("or")}
          <span className="h-px flex-1 bg-white/20" />
        </div>
        <EmailSignIn />
        {migration.kind === "error" && (
          <p className="text-sm text-red-300">{t(`sync.${migration.message}`)}</p>
        )}
        <p className="text-sm text-white/40 text-center">
          {tAuth.rich("consent", {
            link: (chunks) => (
              <Link href="/privacy" className="underline underline-offset-2">{chunks}</Link>
            ),
          })}
        </p>
      </section>
    );
  }

  // ── Signed in ──
  const uid = user.uid;

  return (
    <section className={`${glassCard} p-4 space-y-3`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.photoURL}
              alt={user.displayName ?? ""}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full shrink-0 ring-2 ring-white/30"
            />
          ) : (
            <div className="w-10 h-10 rounded-full shrink-0 bg-white/20 flex items-center justify-center text-white font-semibold text-sm">
              {user.displayName?.[0] ?? user.email?.[0] ?? "?"}
            </div>
          )}
          <div className="min-w-0">
            {user.displayName && (
              <p className="text-sm font-semibold text-white truncate">{user.displayName}</p>
            )}
            <p className="text-sm text-white/60 truncate">{user.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={t("share.label")}
            onClick={() => {
              const url = `${window.location.origin}/users/${uid}`;
              if (navigator.share) {
                navigator.share({ title: t("share.title"), text: t("share.text"), url }).catch(() => {});
              } else {
                navigator.clipboard.writeText(url).catch(() => {});
              }
            }}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-white/10 border border-white/20 text-white/70 hover:text-white hover:bg-white/20 transition-colors"
          >
            <ShareIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Migration prompts */}
      {migration.kind === "checking" && (
        <p className="text-sm text-white/50 animate-pulse">{t("sync.checking")}</p>
      )}

      {migration.kind === "prompt-upload" && (
        <div className="space-y-2">
          <p className="text-sm text-white/80">
            {t.rich("sync.promptUpload", {
              count: migration.localCount,
              strong: (chunks) => <span className="font-semibold">{chunks}</span>,
            })}
          </p>
          <button
            type="button"
            onClick={() => runUpload(uid)}
            className="w-full rounded-full bg-leaf text-white text-sm font-medium py-2 active:scale-95 transition-transform"
          >
            {t("sync.backUpNow")}
          </button>
          <button type="button" onClick={() => dismiss(uid)} className="w-full text-sm text-white/40 hover:text-white/70 transition-colors py-1">
            {t("sync.dismiss")}
          </button>
        </div>
      )}

      {migration.kind === "prompt-restore" && (
        <div className="space-y-2">
          <p className="text-sm text-white/80">
            {t.rich("sync.promptRestore", {
              count: migration.cloudCount,
              strong: (chunks) => <span className="font-semibold">{chunks}</span>,
            })}
          </p>
          <button
            type="button"
            onClick={() => runRestore(uid)}
            className="w-full rounded-full bg-leaf text-white text-sm font-medium py-2 active:scale-95 transition-transform"
          >
            {t("sync.restoreNow")}
          </button>
          <button type="button" onClick={() => dismiss(uid)} className="w-full text-sm text-white/40 hover:text-white/70 transition-colors py-1">
            {t("sync.dismiss")}
          </button>
        </div>
      )}

      {migration.kind === "prompt-conflict" && (
        <div className="space-y-2">
          <p className="text-sm text-white/80">
            {t.rich("sync.promptConflict", {
              local: migration.localCount,
              cloud: migration.cloudCount,
              strong: (chunks) => <span className="font-semibold">{chunks}</span>,
            })}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => runUpload(uid)}
              className="flex-1 rounded-full bg-white/20 border border-white/30 text-white text-sm font-medium py-2 active:scale-95 transition-transform"
            >
              {t("sync.uploadLocal")}
            </button>
            <button
              type="button"
              onClick={() => runRestore(uid)}
              className="flex-1 rounded-full bg-leaf text-white text-sm font-medium py-2 active:scale-95 transition-transform"
            >
              {t("sync.restoreCloud")}
            </button>
          </div>
          <button type="button" onClick={() => dismiss(uid)} className="w-full text-sm text-white/40 hover:text-white/70 transition-colors py-1">
            {t("sync.dismiss")}
          </button>
        </div>
      )}

      {migration.kind === "syncing" && (
        <div className="space-y-1.5">
          <p className="text-sm text-white/60">
            {migration.progress.total > 0
              ? `${migration.progress.done} / ${migration.progress.total}`
              : t("sync.preparing")}
          </p>
          <ProgressBar value={migration.progress.done} total={migration.progress.total} heightClass="h-1.5" />
        </div>
      )}

      {migration.kind === "done" && (
        <p className="text-sm text-emerald-300">{t(`sync.${migration.message}`)}</p>
      )}

      {migration.kind === "error" && (
        <p className="text-sm text-red-300">{t(`sync.${migration.message}`)}</p>
      )}

      {migration.kind === "idle" && (
        <p className="text-sm text-white/40">{t("sync.auto")}</p>
      )}

      <div className="border-t border-white/15" />

      <HomeLocationInline />
    </section>
  );
}

// ─── Weekly Leaderboard ──────────────────────────────────────────────────────

function WeeklyLeaderboardSection({ user }: { user: User | null | undefined }) {
  const t = useTranslations("Profile");
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchWeeklyRareLeaderboard(user.uid)
      .then((rows) => { if (!cancelled) setEntries(rows); })
      .catch(() => { if (!cancelled) setEntries([]); });
    return () => { cancelled = true; };
  }, [user]);

  if (!user) return null;

  const myIndex = entries?.findIndex((e) => e.isSelf) ?? -1;
  const myPosition = myIndex >= 0 ? myIndex + 1 : null;
  const total = entries?.length ?? 0;

  const value = myPosition && total > 1 ? t("rankOf", { position: myPosition, total }) : "—";

  return (
    <Link
      href="/ranking"
      className={`relative ${glassCard} p-3 text-center hover:bg-neutral-950/60 transition-colors`}
    >
      <span className="absolute top-1/2 -translate-y-1/2 right-3 text-white/40 text-2xl leading-none" aria-hidden>›</span>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-sm uppercase tracking-wide text-white/60">{t("weeklyRanking")}</div>
    </Link>
  );
}

// ─── Friends ─────────────────────────────────────────────────────────────────

function FriendsSection({ user }: { user: User | null | undefined }) {
  const t = useTranslations("Profile");
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getFollowing(user.uid)
      .then((list) => { if (!cancelled) setCount(list.length); })
      .catch(() => { if (!cancelled) setCount(0); });
    return () => { cancelled = true; };
  }, [user]);

  if (!user) return null;

  return (
    <Link
      href="/friends"
      className={`relative ${glassCard} p-3 text-center hover:bg-neutral-950/60 transition-colors`}
    >
      <span className="absolute top-1/2 -translate-y-1/2 right-3 text-white/40 text-2xl leading-none" aria-hidden>›</span>
      <div className="text-2xl font-semibold tabular-nums">{count ?? 0}</div>
      <div className="text-sm uppercase tracking-wide text-white/60">{t("friends")}</div>
    </Link>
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
    <div className={`${glassCard} p-3 text-center`}>
      <div className="text-2xl font-semibold tabular-nums">
        {value}
        {suffix}
      </div>
      <div className="text-sm uppercase tracking-wide text-white/60">
        {label}
      </div>
    </div>
  );
}
