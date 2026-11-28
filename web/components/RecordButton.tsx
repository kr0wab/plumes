"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";

import { MicIcon, StopIcon } from "./Icons";

/** True between 22:00 and 06:00 local time. */
function useIsNight() {
  const [isNight, setIsNight] = useState(false);
  useEffect(() => {
    const check = () => {
      const h = new Date().getHours();
      setIsNight(h >= 22 || h < 6);
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return isNight;
}

export interface RecordButtonProps {
  state: "idle" | "requesting" | "recording" | "analyzing";
  onClick: () => void;
  disabled?: boolean;
  remainingSec?: number;
}

export function RecordButton({
  state,
  onClick,
  disabled,
  remainingSec,
}: RecordButtonProps) {
  const t = useTranslations("Record");
  const label = t(state);

  const isRecording = state === "recording";
  const isIdle = state === "idle";
  const isNight = useIsNight();
  const reducedMotion = useReducedMotion();

  return (
    <div className="flex flex-col items-center gap-5">
      <motion.button
        type="button"
        onClick={onClick}
        disabled={disabled || state === "requesting" || state === "analyzing"}
        whileTap={reducedMotion ? {} : { scale: 0.94 }}
        animate={isIdle && !reducedMotion ? { scale: [1, 1.06, 1] } : { scale: 1 }}
        transition={
          isIdle && !reducedMotion
            ? { duration: 3.8, repeat: Infinity, ease: "easeInOut" }
            : { duration: 0.2 }
        }
        aria-label={label}
        className={`relative h-44 w-44 rounded-full ${
          isRecording
            ? "bg-accent recording-ring"
            : isNight
              ? "bg-[#1a3d23] hover:brightness-125"
              : "bg-leaf hover:brightness-110"
        } text-white shadow-xl shadow-leaf/20 disabled:opacity-60 disabled:cursor-not-allowed transition`}
      >
        <span className="relative z-10 flex items-center justify-center h-full">
          {state === "analyzing" ? (
            <svg className="w-20 h-20 animate-spin" viewBox="0 0 80 80" fill="none">
              <circle cx="40" cy="40" r="32" stroke="white" strokeWidth="6" strokeOpacity="0.25" />
              <path d="M40 8 a32 32 0 0 1 32 32" stroke="white" strokeWidth="6" strokeLinecap="round" />
            </svg>
          ) : isRecording ? (
            <StopIcon className="w-20 h-20" />
          ) : (
            <MicIcon className="w-20 h-20" />
          )}
        </span>
      </motion.button>

      {state === "analyzing" && <SlowAnalysisHint />}

      {isRecording && remainingSec !== undefined && (
        <span className="text-4xl font-bold text-white tabular-nums [font-family:var(--font-bungee-hairline)]">
          {Math.ceil(remainingSec)}
        </span>
      )}
    </div>
  );
}

/** Shown only if analysis is still running after a few seconds — the BirdNET
 *  service scales to zero, so the first request after a swap can take 20–40 s.
 *  Mounted only while analyzing, so the timer restarts for every recording. */
const SLOW_ANALYSIS_MS = 5000;

function SlowAnalysisHint() {
  const t = useTranslations("Record");
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW_ANALYSIS_MS);
    return () => clearTimeout(id);
  }, []);

  if (!slow) return null;
  return (
    <div
      role="status"
      className="max-w-[16rem] rounded-2xl bg-black/35 px-4 py-3 text-center backdrop-blur-md"
    >
      <p className="text-sm font-semibold text-white">{t("waking.title")}</p>
      <p className="mt-0.5 text-xs text-white/75">{t("waking.body")}</p>
    </div>
  );
}
