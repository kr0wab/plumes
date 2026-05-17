"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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
import { MAX_DURATION_SEC, startRecording, type RecorderHandle } from "@/lib/recorder";
import { getCachedSpeciesList, saveSighting } from "@/lib/sightings";
import { useDevMode } from "@/lib/devMode";
import { isConfident } from "@/lib/thresholds";
import { usePageCanvas } from "@/lib/usePageCanvas";

type FlowState =
  | { kind: "idle" }
  | { kind: "requesting" }
  | { kind: "recording"; remainingSec: number }
  | { kind: "analyzing"; audioUrl: string; blob: Blob; mimeType: string; durationSec: number; recordedAt: string; lat: number | null; lon: number | null }
  | { kind: "matched"; matches: Match[]; audioUrl: string; blob: Blob; mimeType: string; durationSec: number; recordedAt: string; lat: number | null; lon: number | null; localSpecies: Set<string> }
  | { kind: "error"; message: string };

export default function HomePage() {
  const [flow, setFlow] = useState<FlowState>({ kind: "idle" });
  const [busy, setBusy] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationData | null>(null);
  const [gunAlert, setGunAlert] = useState(false);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const tickRef = useRef<number | null>(null);
  const [devMode] = useDevMode();

  // Onboarding state — null = not yet checked (SSR-safe), false = show, true = skip.
  // Rendered inline as an overlay; no navigation involved.
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  useEffect(() => {
    setOnboarded(localStorage.getItem("plumes_onboarded") === "1");
  }, []);
  const completeOnboarding = useCallback(() => {
    localStorage.setItem("plumes_onboarded", "1");
    setOnboarded(true);
  }, []);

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
    setFlow({ kind: "requesting" });
    let handle: RecorderHandle;
    try {
      handle = await startRecording();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not access the microphone.";
      setFlow({ kind: "error", message });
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
      const message =
        err instanceof Error ? err.message : "Recording failed.";
      setFlow({ kind: "error", message });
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
            const caught: CaughtBird[] = [];
            const badgeIds = new Set<string>();
            const allBadges: CelebrationData["newBadges"] = [];
            for (const match of confident) {
              const res = await saveSighting({
                scientificName: match.scientificName,
                commonName: match.commonName,
                confidence: match.confidence,
                lat,
                lon,
                recordedAt,
                audioBlob: result.blob,
                durationSec: result.durationSec,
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
                  allBadges.push(b);
                  if (b.id === "heads_up") setGunAlert(true);
                }
              }
            }
            setCelebration({ caught, newBadges: allBadges });
          } finally {
            setBusy(false);
            setFlow({ kind: "idle" });
            URL.revokeObjectURL(audioUrl);
          }
          return;
        }
        // All matches below threshold → fall through to show MatchPanel
        // so the user can still pick something manually.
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
      setFlow({
        kind: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to identify recording.",
      });
    }
  }, [devMode]);

  const handleStopEarly = useCallback(() => {
    recorderRef.current?.stopEarly();
  }, []);

  const handleConfirm = useCallback(
    async (matches: Match[]) => {
      if (flow.kind !== "matched" || matches.length === 0) return;
      setBusy(true);
      try {
        const caught: CaughtBird[] = [];
        const badgeIds = new Set<string>();
        const allBadges: CelebrationData["newBadges"] = [];

        // Save sequentially so streak/badge bookkeeping stays consistent.
        for (const match of matches) {
          const result = await saveSighting({
            scientificName: match.scientificName,
            commonName: match.commonName,
            confidence: match.confidence,
            lat: flow.lat,
            lon: flow.lon,
            recordedAt: flow.recordedAt,
            audioBlob: flow.blob,
            durationSec: flow.durationSec,
          });
          caught.push({
            scientificName: result.scientificName,
            commonName: result.commonName,
            imageUrl: result.imageUrl,
            rarityTier: result.rarityTier,
            isNewSpecies: result.isNewSpecies,
            isNonBird: result.isNonBird,
            confidence: match.confidence,
          });
          for (const b of result.newBadges) {
            if (!badgeIds.has(b.id)) {
              badgeIds.add(b.id);
              allBadges.push(b);
              if (b.id === "heads_up") setGunAlert(true);
            }
          }
        }

        setCelebration({ caught, newBadges: allBadges });
        reset(flow.audioUrl);
      } catch (err) {
        setFlow({
          kind: "error",
          message:
            err instanceof Error ? err.message : "Failed to save sighting.",
        });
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
    flow.kind === "idle"
      ? "idle"
      : flow.kind === "requesting"
        ? "requesting"
        : flow.kind === "recording"
          ? "recording"
          : flow.kind === "analyzing"
            ? "analyzing"
            : "idle";

  const showingButton =
    flow.kind === "idle" ||
    flow.kind === "requesting" ||
    flow.kind === "recording" ||
    flow.kind === "analyzing";

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      {onboarded === false && (
        <OnboardingFlow onComplete={completeOnboarding} />
      )}
      <RandomRecordBackdrop />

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
            <div className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-5 space-y-3 w-full">
              <h2 className="font-semibold">Hmm, something went wrong</h2>
              <p className="text-sm text-foreground/70">{flow.message}</p>
              <button
                type="button"
                onClick={() => setFlow({ kind: "idle" })}
                className="rounded-full bg-leaf text-white font-medium py-2 px-5"
              >
                Back
              </button>
            </div>
          )}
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
              <p className="text-sm font-semibold text-white">Gunshot detected nearby</p>
              <p className="text-xs text-white/70">Hunters may be in the area.</p>
              <button
                type="button"
                onClick={() => setGunAlert(false)}
                className="mt-2 rounded-full bg-white text-red-900 text-xs font-semibold py-1.5 px-4"
              >
                Make yourself known
              </button>
            </div>
            <button
              type="button"
              aria-label="Dismiss"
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
function RandomRecordBackdrop() {
  const [pick, setPick] = useState<(typeof BACKDROPS)[number] | null>(null);
  usePageCanvas(pick?.bg ?? null);

  useEffect(() => {
    const hour = new Date().getHours();
    const isNight = hour >= 22 || hour < 6;
    const pool = isNight ? NIGHT_BACKDROPS : BACKDROPS;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    setPick(choice);
  }, []);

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
