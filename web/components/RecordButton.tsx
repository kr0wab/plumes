"use client";

import { motion } from "framer-motion";

import { MicIcon, StopIcon } from "./Icons";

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

  return (
    <div className="flex flex-col items-center gap-5">
      <motion.button
        type="button"
        onClick={onClick}
        disabled={disabled || state === "requesting" || state === "analyzing"}
        whileTap={{ scale: 0.94 }}
        aria-label={label}
        className={`relative h-44 w-44 rounded-full ${
          isRecording
            ? "bg-accent recording-ring"
            : "bg-leaf hover:brightness-110"
        } text-white shadow-xl shadow-leaf/20 disabled:opacity-60 disabled:cursor-not-allowed transition`}
      >
        <span className="relative z-10 flex items-center justify-center h-full">
          {isRecording ? (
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
