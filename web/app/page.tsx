"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";

import {
  CelebrationModal,
  type CaughtBird,
  type CelebrationData,
} from "@/components/CelebrationModal";
import { MatchPanel } from "@/components/MatchPanel";
import { OnboardingFlow } from "@/components/OnboardingFlow";
import { RecordButton } from "@/components/RecordButton";
import type { Match } from "@/lib/api";
import { postIdentify } from "@/lib/api";
import { getFix } from "@/lib/geo";
import {
  AppError,
  MAX_DURATION_SEC,
  startRecording,
  type AppErrorCode,
  type RecorderHandle,
} from "@/lib/recorder";
import { getCachedSpeciesList, saveSighting } from "@/lib/sightings";
import { unlockSecretBadge } from "@/lib/badges";
import { SECRET_BADGES } from "@/lib/nonBirds";
import { useDevMode } from "@/lib/devMode";
import { isConfident } from "@/lib/thresholds";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { noopSubscribe } from "@/lib/clientValue";
import { glassCard } from "@/lib/ui";
import { onAuthStateChanged } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase";
import { autoBackup, publishWeeklyScore } from "@/lib/cloudSync";

type FlowState =
  | { kind: "idle" }
  | { kind: "requesting" }
  | { kind: "recording"; remainingSec: number }
  | { kind: "analyzing"; audioUrl: string; blob: Blob; mimeType: string; durationSec: number; recordedAt: string; lat: number | null; lon: number | null }
  | { kind: "matched"; matches: Match[]; audioUrl: string; blob: Blob; mimeType: string; durationSec: number; recordedAt: string; lat: number | null; lon: number | null; localSpecies: Set<string> }
  | { kind: "error"; code: ErrorCode; status?: number; title?: ErrorTitle };

/** Keys in the "Errors" namespace that the record screen can show. */
type ErrorCode =
  | AppErrorCode
  | "micDenied"
  | "micAccess"
  | "identifyGeneric"
  | "saveFailed";
type ErrorTitle = "genericTitle" | "micDeniedTitle";

/** Map a thrown value to a translatable error code (AppError carries its own). */
function errorState(err: unknown, fallback: ErrorCode): FlowState {
  if (err instanceof AppError) {
    return { kind: "error", code: err.code, status: err.status };
  }
  if (err) console.warn("[record]", err);
  return { kind: "error", code: fallback };
}

async function processSightings(
  matches: Match[],
  {
    lat,
    lon,
    blob,
    mimeType: _mimeType,
    durationSec,
    recordedAt,
  }: {
    lat: number | null;
    lon: number | null;
    blob: Blob;
    mimeType: string;
    durationSec: number;
    recordedAt: string;
  },
  setGunAlert: (v: boolean) => void,
): Promise<{ caught: CaughtBird[]; newBadges: CelebrationData["newBadges"]; gunAlert: boolean }> {
  const caught: CaughtBird[] = [];
  const badgeIds = new Set<string>();
  const newBadges: CelebrationData["newBadges"] = [];
  let gunAlert = false;

  for (const match of matches) {
    const res = await saveSighting({
      scientificName: match.scientificName,
      commonName: match.commonName,
      confidence: match.confidence,
      lat,
      lon,
      recordedAt,
      audioBlob: blob,
      durationSec,
    });
    caught.push({
      scientificName: res.scientificName,
      commonName: res.commonName,
      imageUrl: res.imageUrl,
      rarityTier: res.rarityTier,
      isNewSpecies: res.isNewSpecies,
      isNonBird: res.isNonBird,
      confidence: match.confidence,
    });
    for (const b of res.newBadges) {
      if (!badgeIds.has(b.id)) {
        badgeIds.add(b.id);
        newBadges.push(b);
        if (b.id === "heads_up") {
          gunAlert = true;
          setGunAlert(true);
        }
      }
    }
  }

  // Alpha tester badge: awarded with the first real bird detection (not on
  // launch, and not for a non-bird sound). Idempotent — later calls no-op.
  if (caught.some((c) => !c.isNonBird)) {
    const isNew = await unlockSecretBadge(ALPHA_BADGE_ID);
    const badge = SECRET_BADGES.find((b) => b.id === ALPHA_BADGE_ID);
    if (isNew && badge && !badgeIds.has(badge.id)) newBadges.push(badge);
  }

  return { caught, newBadges, gunAlert };
}

const ALPHA_BADGE_ID = "acanthis_cabaret";

export default function HomePage() {
  const [flow, setFlow] = useState<FlowState>({ kind: "idle" });
  const [busy, setBusy] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationData | null>(null);
  const [gunAlert, setGunAlert] = useState(false);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const tickRef = useRef<number | null>(null);
  const [devMode] = useDevMode();
  const t = useTranslations("Home");
  const tErr = useTranslations("Errors");

  // Onboarding state — null = not yet checked (SSR-safe), false = show, true = skip.
  // Rendered inline as an overlay; no navigation involved.
  const storedOnboarded = useSyncExternalStore(noopSubscribe, readOnboarded, () => null);
  const [justOnboarded, setJustOnboarded] = useState(false);
  const onboarded = justOnboarded || storedOnboarded;
  const completeOnboarding = useCallback(() => {
    localStorage.setItem("plumes_onboarded", "1");
    setJustOnboarded(true);
  }, []);

  // Once per visit when signed in: keep this week's leaderboard score current
  // for friends (they can't read our sightings, only the score we publish),
  // and run the daily full backup (catches recordings whose sync failed).
  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), (user) => {
      if (!user) return;
      publishWeeklyScore(user.uid).catch(() => {});
      autoBackup(user.uid).catch((e) => console.warn("[cloudSync] auto backup failed", e));
    });
  }, []);

  // Location consent — shown once before the first geolocation request.
  const [showLocationPrompt, setShowLocationPrompt] = useState(false);

  // Cleanup any in-flight recording / object URLs when unmounting
  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, []);

  const reset = useCallback((url?: string) => {
    if (url) URL.revokeObjectURL(url);
    setFlow({ kind: "idle" });
  }, []);

  const handleStart = useCallback(async () => {
    // Show the location consent prompt on the very first recording attempt.
    // Read directly from localStorage to avoid stale closure issues.
    if (localStorage.getItem("plumes_location_consent") !== "1") {
      setShowLocationPrompt(true);
      return;
    }
    setFlow({ kind: "requesting" });
    let handle: RecorderHandle;
    try {
      handle = await startRecording();
    } catch (err) {
      const isDenied =
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setFlow(
        isDenied
          ? { kind: "error", code: "micDenied", title: "micDeniedTitle" }
          : errorState(err, "micAccess"),
      );
      return;
    }
    recorderRef.current = handle;

    // Use the 10 s recording window to resolve the GPS fix in the background
    // so we don't block after the user taps stop.
    const fixPromise = getFix();

    const start = performance.now();
    setFlow({ kind: "recording", remainingSec: MAX_DURATION_SEC });

    tickRef.current = window.setInterval(() => {
      const elapsed = (performance.now() - start) / 1000;
      const remaining = Math.max(0, MAX_DURATION_SEC - elapsed);
      setFlow((s) => (s.kind === "recording" ? { ...s, remainingSec: remaining } : s));
      if (remaining <= 0 && tickRef.current) {
        window.clearInterval(tickRef.current);
        tickRef.current = null;
      }
    }, 100);

    // Wait for the recorder to finish (auto-stop after MAX_DURATION_SEC, or
    // user tapped to stop early).
    let result: Awaited<typeof handle.done>;
    try {
      result = await handle.done;
    } catch (err) {
      setFlow(errorState(err, "recordingFailed"));
      return;
    }
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    recorderRef.current = null;

    const recordedAt = new Date().toISOString();
    const audioUrl = URL.createObjectURL(result.blob);

    setFlow({
      kind: "analyzing",
      audioUrl,
      blob: result.blob,
      mimeType: result.mimeType,
      durationSec: result.durationSec,
      recordedAt,
      lat: null,
      lon: null,
    });

    let matches: Match[];
    try {
      // fixPromise was started when recording began — it should be
      // resolved (or near-resolved) by now.
      const fix = await fixPromise;
      const lat = fix?.lat ?? null;
      const lon = fix?.lon ?? null;

      // Run identify + species list in parallel — the list is cached in
      // IndexedDB so it adds no latency on repeat recordings in the same area.
      const [response, speciesList] = await Promise.all([
        postIdentify(result.blob, result.mimeType, { lat, lon, recordedAt }),
        lat != null && lon != null
          ? getCachedSpeciesList(lat, lon).catch(() => [])
          : Promise.resolve([]),
      ]);
      matches = response.matches;

      const localSpecies = new Set(speciesList.map((s) => s.scientificName));

      // Dev mode OFF → auto-confirm confident matches, skip the checkbox UI.
      // Stay in "analyzing" state while saving so the MatchPanel never shows.
      if (!devMode) {
        const confident = matches.filter((m) => isConfident(m, localSpecies));
        if (confident.length > 0) {
          setBusy(true);
          try {
            const { caught, newBadges } = await processSightings(
              confident,
              { lat, lon, blob: result.blob, mimeType: result.mimeType, durationSec: result.durationSec, recordedAt },
              setGunAlert,
            );
            setCelebration({ caught, newBadges });
          } finally {
            setBusy(false);
            setFlow({ kind: "idle" });
            URL.revokeObjectURL(audioUrl);
          }
          return;
        }
        // All matches below threshold → show "No bird detected" card.
        setFlow({
          kind: "matched",
          matches: [],
          audioUrl,
          blob: result.blob,
          mimeType: result.mimeType,
          durationSec: result.durationSec,
          recordedAt,
          lat,
          lon,
          localSpecies,
        });
        return;
      }

      setFlow({
        kind: "matched",
        matches,
        audioUrl,
        blob: result.blob,
        mimeType: result.mimeType,
        durationSec: result.durationSec,
        recordedAt,
        lat,
        lon,
        localSpecies,
      });
    } catch (err) {
      URL.revokeObjectURL(audioUrl);
      setFlow(errorState(err, "identifyGeneric"));
    }
  }, [devMode]);

  const acceptLocation = useCallback(() => {
    localStorage.setItem("plumes_location_consent", "1");
    setShowLocationPrompt(false);
    handleStart();
  }, [handleStart]);

  const declineLocation = useCallback(() => {
    setShowLocationPrompt(false);
    handleStart();
  }, [handleStart]);

  const handleStopEarly = useCallback(() => {
    recorderRef.current?.stopEarly();
  }, []);

  const handleConfirm = useCallback(
    async (matches: Match[]) => {
      if (flow.kind !== "matched" || matches.length === 0) return;
      setBusy(true);
      try {
        // Save sequentially so streak/badge bookkeeping stays consistent.
        const { caught, newBadges } = await processSightings(
          matches,
          { lat: flow.lat, lon: flow.lon, blob: flow.blob, mimeType: flow.mimeType, durationSec: flow.durationSec, recordedAt: flow.recordedAt },
          setGunAlert,
        );

        setCelebration({ caught, newBadges });
        reset(flow.audioUrl);
      } catch (err) {
        setFlow(errorState(err, "saveFailed"));
      } finally {
        setBusy(false);
      }
    },
    [flow, reset],
  );

  const handleDiscard = useCallback(() => {
    if (flow.kind === "matched" || flow.kind === "analyzing") {
      reset(flow.audioUrl);
    } else {
      setFlow({ kind: "idle" });
    }
  }, [flow, reset]);

  const recordingState =
    flow.kind === "matched" || flow.kind === "error" ? "idle" : flow.kind;

  const showingButton =
    flow.kind === "idle" ||
    flow.kind === "requesting" ||
    flow.kind === "recording" ||
    flow.kind === "analyzing";

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      <h1 className="sr-only">{t("srTitle")}</h1>
      {onboarded === false && (
        <OnboardingFlow onComplete={completeOnboarding} />
      )}
      {/* Onboarding owns the status bar colour while it is showing. */}
      <RandomRecordBackdrop yieldCanvas={onboarded === false} />

      {showingButton && (
        // Anchored so the button's vertical center sits at 2/3 of the
        // available column height.
        <div className="absolute inset-x-0 top-2/3 -translate-y-1/2 z-10 flex justify-center px-5">
          <RecordButton
            state={recordingState}
            onClick={flow.kind === "recording" ? handleStopEarly : handleStart}
            remainingSec={
              flow.kind === "recording" ? flow.remainingSec : undefined
            }
          />
        </div>
      )}

      {!showingButton && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 gap-8 max-w-md mx-auto w-full">
          {flow.kind === "matched" && (
            <MatchPanel
              matches={flow.matches}
              audioUrl={flow.audioUrl}
              onConfirm={handleConfirm}
              onDiscard={handleDiscard}
              busy={busy}
              localSpecies={flow.localSpecies}
            />
          )}

          {flow.kind === "error" && (
            <div className={`${glassCard} p-5 space-y-3 w-full`}>
              <h2 className="font-semibold text-white">{tErr(flow.title ?? "genericTitle")}</h2>
              <p className="text-sm text-white/70">{tErr(flow.code, { status: flow.status ?? "" })}</p>
              <button
                type="button"
                onClick={() => setFlow({ kind: "idle" })}
                className="rounded-full bg-leaf text-white font-medium py-2 px-5"
              >
                {t("back")}
              </button>
            </div>
          )}
        </div>
      )}

      {showLocationPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-prompt-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-5 pb-8 sm:pb-0 bg-black/40 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/30 p-6 flex flex-col gap-4">
            <div className="space-y-1.5">
              <h2 id="location-prompt-title" className="text-lg font-semibold text-white">{t("location.title")}</h2>
              <p className="text-sm text-white/75 leading-relaxed">
                {t("location.body")}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => acceptLocation()}
                className="w-full rounded-full bg-leaf text-white font-semibold py-3"
              >
                {t("location.allow")}
              </button>
              <button
                type="button"
                onClick={declineLocation}
                className="w-full rounded-full bg-white/10 text-white/70 font-medium py-3 text-sm"
              >
                {t("location.skip")}
              </button>
            </div>
            <p className="text-xs text-white/40 text-center">
              {t.rich("location.under16", {
                link: (chunks) => (
                  <a href="/privacy" className="underline underline-offset-2">{chunks}</a>
                ),
              })}
            </p>
          </div>
        </div>
      )}

      <CelebrationModal
        data={celebration}
        onClose={() => setCelebration(null)}
      />

      {gunAlert && (
        <div className="fixed bottom-24 inset-x-0 z-50 px-4 flex justify-center">
          <div className="w-full max-w-md rounded-2xl bg-red-900/90 backdrop-blur-xl border border-red-500/50 shadow-xl p-4 flex gap-3 items-start">
            <span className="text-2xl shrink-0">⚠️</span>
            <div className="flex-1 space-y-1">
              <p className="text-sm font-semibold text-white">{t("gun.title")}</p>
              <p className="text-xs text-white/70">{t("gun.body")}</p>
              <button
                type="button"
                onClick={() => setGunAlert(false)}
                className="mt-2 rounded-full bg-white text-red-900 text-xs font-semibold py-1.5 px-4"
              >
                {t("gun.action")}
              </button>
            </div>
            <button
              type="button"
              aria-label={t("dismiss")}
              onClick={() => setGunAlert(false)}
              className="text-white/50 hover:text-white text-lg leading-none mt-0.5"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const BACKDROPS: Array<{ src: string; bg: string }> = [
  { src: "/backgrounds/record-bg-1.svg", bg: "#ced8e2" },
  { src: "/backgrounds/record-bg-2.svg", bg: "#d3d2d3" },
  { src: "/backgrounds/record-bg-3.svg", bg: "#da8a4c" },
  { src: "/backgrounds/record-bg-5.svg", bg: "#859999" },
  { src: "/backgrounds/record-bg-6.svg", bg: "#e3e1d4" },
  { src: "/backgrounds/record-bg-7.svg", bg: "#93b8c0" },
  { src: "/backgrounds/record-bg-8.svg", bg: "#dfeaed" },
  { src: "/backgrounds/record-bg-9.svg", bg: "#a3daf7" },
  { src: "/backgrounds/record-bg-10.svg", bg: "#4a7b89" },
  { src: "/backgrounds/record-bg-11.svg", bg: "#246d64" },
];

// Shown exclusively between 22:00 and 06:00.
const NIGHT_BACKDROPS: Array<{ src: string; bg: string }> = [
  { src: "/backgrounds/record-bg-night-1.svg", bg: "#1b1d27" },
  { src: "/backgrounds/record-bg-night-2.svg", bg: "#4779B4" },
];

/**
 * Picks one of the record-bg-*.svg backdrops at random per page mount.
 * The SVG fills the full page height; the body's --page-canvas variable is
 * overridden to match that backdrop's own background color, so the gutters
 * around the SVG on wider screens blend seamlessly with the artwork.
 *
 * Random selection happens in useEffect (client-only) to avoid SSR/CSR
 * hydration mismatch.
 */
function pickBackdrop(): (typeof BACKDROPS)[number] {
  const hour = new Date().getHours();
  const isNight = hour >= 22 || hour < 6;
  const pool = isNight ? NIGHT_BACKDROPS : BACKDROPS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function readOnboarded(): boolean {
  try {
    return localStorage.getItem("plumes_onboarded") === "1";
  } catch {
    return false;
  }
}

function RandomRecordBackdrop({ yieldCanvas = false }: { yieldCanvas?: boolean }) {
  // Picked once per mount; only shown after hydration (the server renders
  // nothing), so the random choice can't cause a hydration mismatch.
  const [choice] = useState(pickBackdrop);
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const pick = hydrated ? choice : null;
  usePageCanvas(yieldCanvas ? null : pick?.bg ?? null);

  if (!pick) return null;
  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 flex justify-center overflow-hidden pointer-events-none select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={pick.src}
        alt=""
        className="w-full max-w-md h-full object-cover object-center block"
      />
    </div>
  );
}
