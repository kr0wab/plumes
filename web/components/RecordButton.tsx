"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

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
  const label =
    state === "idle"
      ? "Record"
      : state === "requesting"
        ? "Requesting microphone permission"
        : state === "recording"
          ? "Stop recording"
          : "Analyzing recording";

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

      {isRecording && remainingSec !== undefined && (
        <span className="text-4xl font-bold text-white tabular-nums [font-family:var(--font-bungee-hairline)]">
          {Math.ceil(remainingSec)}
        </span>
      )}
    </div>
  );
}
