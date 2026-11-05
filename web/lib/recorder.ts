"use client";

export interface RecordingResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

export interface RecorderHandle {
  done: Promise<RecordingResult>;
  stopEarly: () => void;
  cancel: () => void;
}

export const MAX_DURATION_SEC = 10;

/**
 * Stable codes for user-facing failures in the recording/identify flow. Each
 * one is a key in the "Errors" message namespace; the UI translates it.
 */
export type AppErrorCode =
  | "micUnsupported"
  | "recordingCancelled"
  | "recordingFailed"
  | "identifyBusy"
  | "identifyFailed";

/** An Error carrying a translatable code. `message` stays English for logs. */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status?: number;
  constructor(code: AppErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
];

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of PREFERRED_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* ignore */
    }
  }
  return undefined;
}

export async function startRecording(): Promise<RecorderHandle> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new AppError("micUnsupported", "Microphone not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType } : undefined,
  );

  const chunks: BlobPart[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  });

  const startedAt = performance.now();
  let cancelled = false;

  const done = new Promise<RecordingResult>((resolve, reject) => {
    recorder.addEventListener("stop", () => {
      stream.getTracks().forEach((t) => t.stop());
      if (cancelled) {
        reject(new AppError("recordingCancelled", "Recording cancelled"));
        return;
      }
      const durationSec = (performance.now() - startedAt) / 1000;
      const finalMime = recorder.mimeType || mimeType || "audio/webm";
      const blob = new Blob(chunks, { type: finalMime });
      resolve({ blob, mimeType: finalMime, durationSec });
    });
    recorder.addEventListener("error", () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new AppError("recordingFailed", "Recording failed"));
    });
  });

  recorder.start();

  const autoStopTimer = window.setTimeout(() => {
    if (recorder.state === "recording") recorder.stop();
  }, MAX_DURATION_SEC * 1000 + 200);

  const safeStop = () => {
    window.clearTimeout(autoStopTimer);
    if (recorder.state === "recording") recorder.stop();
  };

  return {
    done,
    stopEarly: safeStop,
    cancel: () => {
      cancelled = true;
      window.clearTimeout(autoStopTimer);
      try {
        if (recorder.state === "recording") recorder.stop();
      } catch {
        /* ignore */
      }
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

export function extensionFor(mimeType: string): string {
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4")) return "m4a";
  if (mimeType.includes("wav")) return "wav";
  return "bin";
}
